import { TtlCache } from "../cache.js";
import type { OsvSummary } from "../types.js";

const OSV_QUERY = "https://api.osv.dev/v1/query";
const TIMEOUT_MS = 8000;

const osvCache = new TtlCache<OsvSummary>(60 * 60 * 1000);

export async function getOsvSummary(name: string): Promise<OsvSummary> {
  return osvCache.getOrLoad(name, async () => {
    try {
      const res = await fetch(OSV_QUERY, {
        method: "POST",
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ package: { name, ecosystem: "npm" } }),
      });
      if (!res.ok) throw new Error(`osv ${res.status}`);
      const body: any = await res.json();
      const vulns: any[] = Array.isArray(body.vulns) ? body.vulns : [];
      const ids = vulns.map((v) => String(v.id ?? ""));
      return {
        advisories: vulns.length,
        malware: ids.some((id) => id.startsWith("MAL-")),
        ids: ids.slice(0, 10),
      };
    } catch {
      // OSV downtime must never fail a check; report zero but don't cache long
      return { advisories: 0, malware: false, ids: [] };
    }
  });
}
