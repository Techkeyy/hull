import { TtlCache } from "../cache.js";
import type { NpmMetadata } from "../types.js";

const REGISTRY = "https://registry.npmjs.org";
const DOWNLOADS = "https://api.npmjs.org/downloads/point/last-week";
const TIMEOUT_MS = 8000;

const metadataCache = new TtlCache<NpmMetadata>(60 * 60 * 1000);
const downloadsCache = new TtlCache<number | null>(60 * 60 * 1000);

async function fetchJson(url: string): Promise<{ status: number; body: any }> {
  const res = await fetch(url, {
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: { accept: "application/json", "user-agent": "hull-security-check/0.1" },
  });
  if (res.status === 404) return { status: 404, body: null };
  if (!res.ok) throw new Error(`upstream ${res.status} for ${url}`);
  return { status: res.status, body: await res.json() };
}

/** Encode a package name for registry URLs (scoped packages need %2F). */
function encodeName(name: string): string {
  return name.startsWith("@") ? name.replace("/", "%2F") : encodeURIComponent(name);
}

const INSTALL_SCRIPT_KEYS = ["preinstall", "install", "postinstall"];

export async function getNpmMetadata(name: string): Promise<NpmMetadata> {
  return metadataCache.getOrLoad(name, async () => {
    const { status, body } = await fetchJson(`${REGISTRY}/${encodeName(name)}`);
    if (status === 404 || !body) {
      return {
        exists: false,
        createdAt: null,
        latestVersion: null,
        maintainers: null,
        installScripts: false,
        deprecated: false,
      };
    }
    const latestVersion: string | null = body["dist-tags"]?.latest ?? null;
    const latest = latestVersion ? body.versions?.[latestVersion] : undefined;
    const scripts = latest?.scripts ?? {};
    return {
      exists: true,
      createdAt: body.time?.created ?? null,
      latestVersion,
      maintainers: Array.isArray(body.maintainers) ? body.maintainers.length : null,
      installScripts: INSTALL_SCRIPT_KEYS.some((k) => typeof scripts[k] === "string"),
      deprecated: typeof latest?.deprecated === "string",
    };
  });
}

/** Weekly downloads; null if unavailable. */
export async function getWeeklyDownloads(name: string): Promise<number | null> {
  return downloadsCache.getOrLoad(name, async () => {
    try {
      const { status, body } = await fetchJson(`${DOWNLOADS}/${encodeName(name)}`);
      if (status === 404 || !body) return null;
      return typeof body.downloads === "number" ? body.downloads : null;
    } catch {
      return null; // downloads API flakiness must never fail a check
    }
  });
}
