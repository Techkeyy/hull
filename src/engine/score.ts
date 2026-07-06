import type { CheckResult, PackageFacts, Registry, Verdict } from "../types.js";
import type { NearMatch } from "./corpus.js";

export interface ScoreInput {
  registry: Registry;
  name: string;
  facts: PackageFacts;
  nearMatch: NearMatch | null; // popular package this name is suspiciously close to
  deprecated: boolean;
}

function fmtDownloads(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${Math.round(n / 1_000)}K`;
  return String(n);
}

/**
 * Deterministic verdict rules. Order matters: each early return is a strictly
 * stronger signal than everything below it.
 */
export function score(input: ScoreInput): CheckResult {
  const { registry, name, facts, nearMatch, deprecated } = input;
  const reasons: string[] = [];
  const didYouMean = nearMatch
    ? `${nearMatch.name}`
    : null;

  const base = (verdict: Verdict, risk_score: number): CheckResult => ({
    registry,
    name,
    verdict,
    risk_score,
    reasons,
    did_you_mean: didYouMean,
    facts,
  });

  // 1. Known malware — nothing else matters
  if (facts.osv_malware) {
    reasons.push("flagged as MALWARE in the OSV database");
    if (nearMatch) {
      reasons.push(
        `name is ${nearMatch.distance === 0 ? "a lookalike" : `${nearMatch.distance} edit(s)`} of '${nearMatch.name}' (${fmtDownloads(nearMatch.weeklyDownloads)} weekly downloads) — classic typosquat`,
      );
    }
    return base("malicious", 100);
  }

  // 2. Doesn't exist — hallucinated name
  if (!facts.exists) {
    reasons.push(`no package named '${name}' exists on ${registry}`);
    if (nearMatch) {
      reasons.push(
        `you probably meant '${nearMatch.name}' (${fmtDownloads(nearMatch.weeklyDownloads)} weekly downloads)`,
      );
      reasons.push(
        "hallucinated names like this get registered by attackers (slopsquatting) — do not retry the install later",
      );
    }
    return base("hallucinated", nearMatch ? 95 : 85);
  }

  // 3. Popular, established package — safe (with informational notes)
  if (facts.is_popular) {
    reasons.push(
      `established package${facts.weekly_downloads ? ` with ${fmtDownloads(facts.weekly_downloads)} weekly downloads` : ""}`,
    );
    if (facts.install_scripts) reasons.push("note: runs install scripts (normal for this package)");
    if (facts.osv_advisories > 0) {
      reasons.push(`${facts.osv_advisories} known vulnerability advisories — check the version you pin`);
      return base("caution", 30);
    }
    if (deprecated) {
      reasons.push("latest version is deprecated by its maintainer");
      return base("caution", 25);
    }
    return base("safe", 0);
  }

  // 4. Exists, is NOT popular, but sits close to a popular name → typosquat shape.
  //    Age is the discriminator: real typosquats are young. An established
  //    package that merely resembles a popular name gets a caution, not an alarm.
  const young = facts.age_days !== null && facts.age_days < 90;
  const unloved = (facts.weekly_downloads ?? 0) < 1000;
  if (nearMatch) {
    const proximity = `name is ${nearMatch.distance === 0 ? "a lookalike variant" : `${nearMatch.distance} edit(s) away`} from '${nearMatch.name}' (${fmtDownloads(nearMatch.weeklyDownloads)} weekly downloads)`;
    if (young && (unloved || facts.install_scripts)) {
      reasons.push(proximity);
      reasons.push(`created only ${facts.age_days} days ago`);
      if (unloved) reasons.push(`only ${facts.weekly_downloads ?? 0} weekly downloads`);
      if (facts.install_scripts) reasons.push("runs scripts on install — code executes the moment you install it");
      if ((facts.maintainers ?? 0) <= 1) reasons.push("single maintainer");
      reasons.push(`likely typosquat — did you mean '${nearMatch.name}'?`);
      return base("suspicious", facts.install_scripts ? 90 : 80);
    }
    if (unloved) {
      reasons.push(proximity);
      reasons.push(
        `this package is ${facts.age_days !== null ? `${Math.floor(facts.age_days / 365)}+ years old` : "long established"} so it is probably legitimate — but verify you didn't mean '${nearMatch.name}'`,
      );
      if (facts.install_scripts) reasons.push("runs scripts on install");
      return base("caution", 40);
    }
  }

  // 5. Ordinary long-tail package — grade on hygiene
  let riskScore = 0;
  if (facts.age_days !== null && facts.age_days < 30) {
    reasons.push(`very new package (${facts.age_days} days old)`);
    riskScore += 25;
  }
  if ((facts.weekly_downloads ?? 0) < 100) {
    reasons.push(`minimal adoption (${facts.weekly_downloads ?? 0} weekly downloads)`);
    riskScore += 15;
  }
  if (facts.install_scripts) {
    reasons.push("runs scripts on install");
    riskScore += 20;
  }
  if (facts.osv_advisories > 0) {
    reasons.push(`${facts.osv_advisories} known vulnerability advisories`);
    riskScore += 25;
  }
  if (deprecated) {
    reasons.push("latest version is deprecated by its maintainer");
    riskScore += 10;
  }
  if (nearMatch) {
    reasons.push(
      `name resembles '${nearMatch.name}' (${fmtDownloads(nearMatch.weeklyDownloads)} weekly downloads) but this package is established enough to be distinct`,
    );
  }
  if (riskScore === 0) {
    reasons.push("no risk signals detected");
    return base("safe", 0);
  }
  return base(riskScore >= 45 ? "suspicious" : "caution", Math.min(riskScore, 75));
}
