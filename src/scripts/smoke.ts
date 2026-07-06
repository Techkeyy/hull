/**
 * Live smoke test against real registries — the MVP.md acceptance cases.
 * Run: tsx src/scripts/smoke.ts
 */
import { checkPackage } from "../engine/check.js";
import { loadCorpus } from "../engine/corpus.js";

const CASES = [
  "lucide", // safe, popular
  "lucid", // exists! old dashboard lib — must NOT false-alarm if established
  "lucide-reacts", // plural slip of lucide-react
  "hull-definitely-not-a-package-xq81", // hallucinated, no near match
  "date-fns", // boring safe
  "expres", // near 'express'
  "event-stream", // historical incident package (now cleaned)
  "colours", // classic typosquat territory for 'colors'
] as const;

async function main() {
  const size = loadCorpus();
  console.log(`corpus: ${size} entries\n`);
  for (const name of CASES) {
    const started = Date.now();
    const result = await checkPackage("npm", name);
    console.log(
      `${result.verdict.toUpperCase().padEnd(12)} ${String(result.risk_score).padStart(3)}  ${name}` +
        (result.did_you_mean ? `  → did you mean '${result.did_you_mean}'?` : "") +
        `  (${Date.now() - started}ms)`,
    );
    for (const reason of result.reasons) console.log(`    - ${reason}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
