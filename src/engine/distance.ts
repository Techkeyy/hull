/**
 * Damerau-Levenshtein distance (optimal string alignment variant) with an
 * early-exit cutoff. Returns cutoff+1 when the distance exceeds the cutoff.
 */
export function damerauLevenshtein(a: string, b: string, cutoff = 2): number {
  if (a === b) return 0;
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > cutoff) return cutoff + 1;

  let prev2: number[] = [];
  let prev = Array.from({ length: lb + 1 }, (_, j) => j);
  let curr = new Array<number>(lb + 1);

  for (let i = 1; i <= la; i++) {
    curr[0] = i;
    let rowMin = curr[0];
    for (let j = 1; j <= lb; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let val = Math.min(
        prev[j] + 1, // deletion
        curr[j - 1] + 1, // insertion
        prev[j - 1] + cost, // substitution
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        val = Math.min(val, prev2[j - 2] + 1); // transposition
      }
      curr[j] = val;
      if (val < rowMin) rowMin = val;
    }
    if (rowMin > cutoff) return cutoff + 1;
    [prev2, prev, curr] = [prev, curr, prev2.length ? prev2 : new Array(lb + 1)];
  }
  return prev[lb] <= cutoff ? prev[lb] : cutoff + 1;
}

/**
 * Generate deterministic "AI-slip" variants of a name: the shapes hallucinated
 * or squatted names typically take relative to the real package.
 */
export function nameVariants(name: string): Set<string> {
  const variants = new Set<string>();
  const bare = name.startsWith("@") ? name.split("/")[1] ?? name : name;

  variants.add(bare);
  // separator confusion
  variants.add(bare.replaceAll("-", ""));
  variants.add(bare.replaceAll("-", "_"));
  variants.add(bare.replaceAll("_", "-"));
  variants.add(bare.replaceAll("_", ""));
  // singular/plural slip
  if (bare.endsWith("s")) variants.add(bare.slice(0, -1));
  else variants.add(bare + "s");
  // js/ts suffix confusion
  for (const suffix of ["js", "-js", ".js", "ts", "-ts"]) {
    if (bare.endsWith(suffix)) variants.add(bare.slice(0, -suffix.length));
    else variants.add(bare + suffix);
  }
  variants.delete("");
  return variants;
}
