/**
 * Builds data/corpus-npm.json: the high-impact npm package names HULL compares
 * queries against, enriched with weekly download counts (bulk API, unscoped
 * only — scoped packages keep downloads=0 but still count as popular).
 *
 * Run: npm run corpus  (refresh occasionally; snapshot is committed)
 */
import { npmHighImpact } from "npm-high-impact";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const OUT = path.join(process.cwd(), "data", "corpus-npm.json");
const BULK = "https://api.npmjs.org/downloads/point/last-week";
const BATCH = 128;

/**
 * Popular packages agents install constantly that npm-high-impact misses
 * (its snapshot lags the vibe-coding-era ecosystem).
 */
const SUPPLEMENT = [
  "lucide",
  "lucide-react",
  "hono",
  "zustand",
  "drizzle-orm",
  "elysia",
  "ai",
  "openai",
  "@anthropic-ai/sdk",
];

async function main() {
  const names: string[] = [...new Set([...npmHighImpact, ...SUPPLEMENT])];
  console.log(`corpus source: ${names.length} high-impact packages`);

  const downloads = new Map<string, number>();
  const unscoped = names.filter((n) => !n.startsWith("@"));

  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

  for (let i = 0; i < unscoped.length; i += BATCH) {
    const batch = unscoped.slice(i, i + BATCH);
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        const res = await fetch(`${BULK}/${batch.join(",")}`, {
          signal: AbortSignal.timeout(15000),
        });
        if (res.status === 429) {
          const wait = 2000 * 2 ** attempt;
          console.warn(`batch ${i / BATCH}: 429, backing off ${wait}ms`);
          await sleep(wait);
          continue;
        }
        if (!res.ok) throw new Error(`bulk ${res.status}`);
        const body: any = await res.json();
        for (const name of batch) {
          const d = body[name]?.downloads;
          if (typeof d === "number") downloads.set(name, d);
        }
        break;
      } catch (err) {
        console.warn(`batch ${i / BATCH} attempt ${attempt}: ${err}`);
        await sleep(1000);
      }
    }
    await sleep(400); // stay under the rate limit
    if (i % (BATCH * 10) === 0) console.log(`  ${i}/${unscoped.length}`);
  }

  const corpus = names
    .map((name) => ({ name, weeklyDownloads: downloads.get(name) ?? 0 }))
    .sort((a, b) => b.weeklyDownloads - a.weeklyDownloads);

  await mkdir(path.dirname(OUT), { recursive: true });
  await writeFile(OUT, JSON.stringify({ builtAt: new Date().toISOString(), corpus }, null, 0));
  console.log(`wrote ${corpus.length} entries → ${OUT}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
