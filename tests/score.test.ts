import { describe, expect, it } from "vitest";
import { score, type ScoreInput } from "../src/engine/score.js";
import type { PackageFacts } from "../src/types.js";

const baseFacts: PackageFacts = {
  exists: true,
  age_days: 2000,
  weekly_downloads: 500_000,
  maintainers: 5,
  install_scripts: false,
  osv_advisories: 0,
  osv_malware: false,
  latest_version: "1.0.0",
  is_popular: false,
};

function input(overrides: Partial<ScoreInput> & { facts?: Partial<PackageFacts> }): ScoreInput {
  return {
    registry: "npm",
    name: "test-pkg",
    deprecated: false,
    nearMatch: null,
    ...overrides,
    facts: { ...baseFacts, ...(overrides.facts ?? {}) },
  };
}

describe("score", () => {
  it("nonexistent package near a popular name → hallucinated + did_you_mean", () => {
    const result = score(
      input({
        name: "lucid",
        facts: { exists: false, age_days: null, weekly_downloads: null, maintainers: null },
        nearMatch: { name: "lucide", weeklyDownloads: 48_000_000, distance: 1, via: "edit-distance" },
      }),
    );
    expect(result.verdict).toBe("hallucinated");
    expect(result.did_you_mean).toBe("lucide");
    expect(result.risk_score).toBeGreaterThanOrEqual(90);
  });

  it("nonexistent package with no near match → still hallucinated", () => {
    const result = score(
      input({ name: "xqz-nonexistent-thing", facts: { exists: false } }),
    );
    expect(result.verdict).toBe("hallucinated");
    expect(result.did_you_mean).toBeNull();
  });

  it("OSV malware flag → malicious, always", () => {
    const result = score(input({ facts: { osv_malware: true, osv_advisories: 1 } }));
    expect(result.verdict).toBe("malicious");
    expect(result.risk_score).toBe(100);
  });

  it("popular established package → safe", () => {
    const result = score(input({ name: "date-fns", facts: { is_popular: true, weekly_downloads: 30_000_000 } }));
    expect(result.verdict).toBe("safe");
    expect(result.risk_score).toBe(0);
  });

  it("popular package WITH install scripts → still safe, noted in reasons", () => {
    const result = score(input({ name: "esbuild", facts: { is_popular: true, install_scripts: true } }));
    expect(result.verdict).toBe("safe");
    expect(result.reasons.join(" ")).toMatch(/install scripts/);
  });

  it("popular package with advisories → caution, not false alarm", () => {
    const result = score(input({ name: "lodash", facts: { is_popular: true, osv_advisories: 3 } }));
    expect(result.verdict).toBe("caution");
  });

  it("new low-download package near popular name → suspicious typosquat", () => {
    const result = score(
      input({
        name: "lucid",
        facts: { age_days: 4, weekly_downloads: 12, maintainers: 1, install_scripts: true },
        nearMatch: { name: "lucide", weeklyDownloads: 48_000_000, distance: 1, via: "edit-distance" },
      }),
    );
    expect(result.verdict).toBe("suspicious");
    expect(result.risk_score).toBe(90);
    expect(result.did_you_mean).toBe("lucide");
  });

  it("established package that happens to sit near a popular name → not punished", () => {
    const result = score(
      input({
        name: "lucid",
        facts: { age_days: 3000, weekly_downloads: 50_000 },
        nearMatch: { name: "lucide", weeklyDownloads: 48_000_000, distance: 1, via: "edit-distance" },
      }),
    );
    expect(["safe", "caution"]).toContain(result.verdict);
  });

  it("ordinary long-tail package with no signals → safe", () => {
    const result = score(input({ facts: { weekly_downloads: 2_000 } }));
    expect(result.verdict).toBe("safe");
  });

  it("brand-new zero-download package with install scripts → suspicious", () => {
    const result = score(
      input({ facts: { age_days: 3, weekly_downloads: 5, install_scripts: true } }),
    );
    expect(result.verdict).toBe("suspicious");
  });
});
