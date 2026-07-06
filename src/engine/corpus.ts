import { readFileSync } from "node:fs";
import path from "node:path";
import { damerauLevenshtein, nameVariants } from "./distance.js";

export interface CorpusEntry {
  name: string;
  weeklyDownloads: number;
}

export interface NearMatch {
  name: string;
  weeklyDownloads: number;
  distance: number; // 0 = exact/variant match
  via: "exact" | "variant" | "edit-distance";
}

let entries: CorpusEntry[] = [];
let byName = new Map<string, CorpusEntry>();
// variant string -> the popular package it is a variant of (highest-downloads wins)
let variantIndex = new Map<string, CorpusEntry>();

export function loadCorpus(file = path.join(process.cwd(), "data", "corpus-npm.json")): number {
  const raw = JSON.parse(readFileSync(file, "utf8"));
  entries = raw.corpus as CorpusEntry[]; // already sorted by downloads desc
  byName = new Map(entries.map((e) => [e.name, e]));
  variantIndex = new Map();
  for (const entry of entries) {
    for (const variant of nameVariants(entry.name)) {
      if (variant === entry.name) continue;
      if (!variantIndex.has(variant)) variantIndex.set(variant, entry);
    }
  }
  return entries.length;
}

export function isPopular(name: string): boolean {
  return byName.has(name);
}

export function popularEntry(name: string): CorpusEntry | undefined {
  return byName.get(name);
}

/** Edit-distance cutoff scaled by name length — short names match too easily. */
function cutoffFor(name: string): number {
  if (name.length <= 4) return 0;
  if (name.length <= 6) return 1;
  return 2;
}

/**
 * A suggestion must be a package the agent plausibly MEANT — obscure corpus
 * entries (mostly scoped, downloads unknown) may count as popular for
 * membership but are never offered as did_you_mean targets.
 */
const MIN_SUGGEST_DOWNLOADS = 100_000;

function prefixRelated(a: string, b: string): boolean {
  return a.startsWith(b) || b.startsWith(a);
}

/**
 * Find the popular package the queried name most plausibly "meant".
 * Returns null when the name IS popular or nothing is close enough.
 */
export function nearestPopular(query: string): NearMatch | null {
  if (byName.has(query)) return null;

  const candidates: NearMatch[] = [];

  // 1. query is a known variant shape of a popular package
  const viaVariant = variantIndex.get(query);
  if (viaVariant && viaVariant.weeklyDownloads >= MIN_SUGGEST_DOWNLOADS) {
    candidates.push({ ...viaVariant, distance: 0, via: "variant" });
  }
  // 2. a variant of the query IS a popular package (covers both directions)
  for (const variant of nameVariants(query)) {
    const hit = byName.get(variant);
    if (hit && hit.weeklyDownloads >= MIN_SUGGEST_DOWNLOADS) {
      candidates.push({ ...hit, distance: 0, via: "variant" });
    }
  }

  // 3. edit-distance scan
  const cutoff = cutoffFor(query);
  if (cutoff > 0) {
    for (const entry of entries) {
      if (entry.weeklyDownloads < MIN_SUGGEST_DOWNLOADS) continue;
      const d = damerauLevenshtein(query, entry.name, cutoff);
      if (d > cutoff) continue;
      candidates.push({ ...entry, distance: d, via: "edit-distance" });
    }
  }

  if (candidates.length === 0) return null;
  // closest distance wins; prefix relation (truncation slips like lucid→lucide)
  // beats raw popularity at equal distance; downloads break remaining ties
  candidates.sort((a, b) => {
    if (a.distance !== b.distance) return a.distance - b.distance;
    const ap = prefixRelated(a.name, query) ? 1 : 0;
    const bp = prefixRelated(b.name, query) ? 1 : 0;
    if (ap !== bp) return bp - ap;
    return b.weeklyDownloads - a.weeklyDownloads;
  });
  return candidates[0];
}
