import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";

const FILE = path.join(process.cwd(), "data", "stats.json");

interface Stats {
  checks_served: number;
  packages_flagged: number;
  since: string;
}

let stats: Stats = { checks_served: 0, packages_flagged: 0, since: new Date().toISOString() };
let dirty = false;

try {
  stats = { ...stats, ...JSON.parse(readFileSync(FILE, "utf8")) };
} catch {
  // first run
}

export function recordCheck(count: number, flagged: number): void {
  stats.checks_served += count;
  stats.packages_flagged += flagged;
  dirty = true;
}

export function getStats(): Stats {
  return { ...stats };
}

function flush(): void {
  if (!dirty) return;
  try {
    mkdirSync(path.dirname(FILE), { recursive: true });
    writeFileSync(FILE, JSON.stringify(stats));
    dirty = false;
  } catch {
    // stats must never take the service down
  }
}

setInterval(flush, 30_000).unref();
process.on("exit", flush);
