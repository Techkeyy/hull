import { getNpmMetadata, getWeeklyDownloads } from "../clients/npm.js";
import { getOsvSummary } from "../clients/osv.js";
import type { CheckResult, ManifestReport, Registry, Verdict } from "../types.js";
import { isPopular, nearestPopular, popularEntry } from "./corpus.js";
import { score } from "./score.js";

const VALID_NAME = /^(@[a-z0-9-~][a-z0-9-._~]*\/)?[a-z0-9-~][a-z0-9-._~]*$/;

export async function checkPackage(registry: Registry, rawName: string): Promise<CheckResult> {
  const name = rawName.trim();
  if (!VALID_NAME.test(name) || name.length > 214) {
    return {
      registry,
      name,
      verdict: "hallucinated",
      risk_score: 85,
      reasons: [`'${name}' is not even a valid ${registry} package name — almost certainly hallucinated`],
      did_you_mean: null,
      facts: {
        exists: false, age_days: null, weekly_downloads: null, maintainers: null,
        install_scripts: false, osv_advisories: 0, osv_malware: false,
        latest_version: null, is_popular: false,
      },
    };
  }

  const [metadata, osv] = await Promise.all([getNpmMetadata(name), getOsvSummary(name)]);
  const popular = isPopular(name);

  // downloads: use corpus value for popular packages (bulk-enriched), live otherwise
  let weeklyDownloads: number | null = null;
  if (metadata.exists) {
    const corpusDl = popularEntry(name)?.weeklyDownloads;
    weeklyDownloads = corpusDl && corpusDl > 0 ? corpusDl : await getWeeklyDownloads(name);
  }

  const ageDays = metadata.createdAt
    ? Math.floor((Date.now() - Date.parse(metadata.createdAt)) / 86_400_000)
    : null;

  return score({
    registry,
    name,
    facts: {
      exists: metadata.exists,
      age_days: ageDays,
      weekly_downloads: weeklyDownloads,
      maintainers: metadata.maintainers,
      install_scripts: metadata.installScripts,
      osv_advisories: osv.advisories,
      osv_malware: osv.malware,
      latest_version: metadata.latestVersion,
      is_popular: popular,
    },
    nearMatch: popular ? null : nearestPopular(name),
    deprecated: metadata.deprecated,
  });
}

const VERDICT_RANK: Record<Verdict, number> = {
  malicious: 4,
  hallucinated: 3,
  suspicious: 2,
  caution: 1,
  safe: 0,
};

/** Extract dependency names from package.json content or a plain list. */
export function parseManifest(content: string): string[] {
  const names = new Set<string>();
  try {
    const json = JSON.parse(content);
    for (const key of ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies"]) {
      const deps = json[key];
      if (deps && typeof deps === "object") for (const name of Object.keys(deps)) names.add(name);
    }
    if (names.size > 0) return [...names];
  } catch {
    // not JSON — treat as newline/comma-separated list
  }
  for (const token of content.split(/[\n,]+/)) {
    const name = token.trim().replace(/@[~^]?[\d*x].*$/, ""); // strip version suffix like pkg@^1.2
    if (name && !name.startsWith("#") && name.length <= 214) names.add(name);
  }
  return [...names];
}

export async function checkManifest(registry: Registry, content: string): Promise<ManifestReport> {
  const names = parseManifest(content).slice(0, 500);
  const results: CheckResult[] = [];
  const CONCURRENCY = 8;
  for (let i = 0; i < names.length; i += CONCURRENCY) {
    const batch = await Promise.all(
      names.slice(i, i + CONCURRENCY).map((name) => checkPackage(registry, name)),
    );
    results.push(...batch);
  }
  results.sort((a, b) => VERDICT_RANK[b.verdict] - VERDICT_RANK[a.verdict] || b.risk_score - a.risk_score);

  const counts: Record<Verdict, number> = { safe: 0, caution: 0, suspicious: 0, hallucinated: 0, malicious: 0 };
  for (const result of results) counts[result.verdict]++;

  const overall =
    counts.malicious + counts.hallucinated + counts.suspicious > 0
      ? "fail"
      : counts.caution > 0
        ? "warn"
        : "pass";

  return { registry, total: results.length, counts, overall, results };
}
