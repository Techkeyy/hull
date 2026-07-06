export type Registry = "npm";

export type Verdict =
  | "safe"
  | "caution"
  | "suspicious"
  | "hallucinated"
  | "malicious";

export interface PackageFacts {
  exists: boolean;
  age_days: number | null;
  weekly_downloads: number | null;
  maintainers: number | null;
  install_scripts: boolean;
  osv_advisories: number;
  osv_malware: boolean;
  latest_version: string | null;
  is_popular: boolean;
}

export interface CheckResult {
  registry: Registry;
  name: string;
  verdict: Verdict;
  risk_score: number; // 0-100
  reasons: string[];
  did_you_mean: string | null;
  facts: PackageFacts;
}

export interface ManifestReport {
  registry: Registry;
  total: number;
  counts: Record<Verdict, number>;
  overall: "pass" | "warn" | "fail";
  results: CheckResult[]; // worst first
}

export interface NpmMetadata {
  exists: boolean;
  createdAt: string | null;
  latestVersion: string | null;
  maintainers: number | null;
  installScripts: boolean;
  deprecated: boolean;
}

export interface OsvSummary {
  advisories: number;
  malware: boolean;
  ids: string[];
}
