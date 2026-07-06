import { describe, expect, it } from "vitest";
import { damerauLevenshtein, nameVariants } from "../src/engine/distance.js";

describe("damerauLevenshtein", () => {
  it("returns 0 for identical strings", () => {
    expect(damerauLevenshtein("lucide", "lucide")).toBe(0);
  });

  it("counts single deletion (lucid vs lucide)", () => {
    expect(damerauLevenshtein("lucid", "lucide")).toBe(1);
  });

  it("counts substitution", () => {
    expect(damerauLevenshtein("react", "reacr")).toBe(1);
  });

  it("counts transposition as 1 (the classic typo)", () => {
    expect(damerauLevenshtein("axios", "axois")).toBe(1);
  });

  it("respects cutoff with early exit", () => {
    expect(damerauLevenshtein("completely", "different", 2)).toBe(3);
  });

  it("length-difference prefilter works", () => {
    expect(damerauLevenshtein("ab", "abcdef", 2)).toBe(3);
  });
});

describe("nameVariants", () => {
  it("generates separator swaps", () => {
    const variants = nameVariants("date-fns");
    expect(variants).toContain("datefns");
    expect(variants).toContain("date_fns");
  });

  it("generates singular/plural slips", () => {
    expect(nameVariants("lodash")).toContain("lodashs");
    expect(nameVariants("date-fns")).toContain("date-fn");
  });

  it("generates js-suffix confusion", () => {
    expect(nameVariants("dayjs")).toContain("day");
    expect(nameVariants("moment")).toContain("momentjs");
  });

  it("strips scope for scoped packages", () => {
    expect(nameVariants("@tanstack/react-query")).toContain("react-query");
  });
});
