import { describe, expect, it } from "vitest";
import { checkFill, checkMcq, checkNumeric, checkOrder, normalizeText, parseNumber, seededShuffle } from "@/lib/grading";

describe("normalizeText", () => {
  it("lowercases, trims, strips accents, punctuation and leading articles", () => {
    expect(normalizeText("  The Café!! ")).toBe("cafe");
    expect(normalizeText("An   apple")).toBe("apple");
  });
});

describe("checkFill", () => {
  it("accepts any listed answer, case-insensitively", () => {
    expect(checkFill("Sample Space", ["sample space", "outcome space"])).toBe(true);
    expect(checkFill("outcome space.", ["sample space", "outcome space"])).toBe(true);
  });
  it("accepts symbol and code answers", () => {
    expect(checkFill(":", ["colon", ":"])).toBe(true);
    expect(checkFill(" : ", ["colon", ":"])).toBe(true);
    expect(checkFill("x=5", ["x = 5"])).toBe(true);
    expect(checkFill("==", ["=="])).toBe(true);
    expect(checkFill(";", [":"])).toBe(false);
  });

  it("rejects empty and wrong answers", () => {
    expect(checkFill("", ["x"])).toBe(false);
    expect(checkFill("event", ["sample space"])).toBe(false);
  });
});

describe("parseNumber", () => {
  it("parses decimals, fractions, commas and percents", () => {
    expect(parseNumber("0.5")).toBe(0.5);
    expect(parseNumber("1/4")).toBe(0.25);
    expect(parseNumber("1,000")).toBe(1000);
    expect(parseNumber("25%")).toBe(25);
    expect(parseNumber(".5")).toBe(0.5);
  });
  it("returns null for junk and divide-by-zero", () => {
    expect(parseNumber("abc")).toBeNull();
    expect(parseNumber("1/0")).toBeNull();
    expect(parseNumber("")).toBeNull();
  });
});

describe("checkNumeric", () => {
  it("respects tolerance", () => {
    expect(checkNumeric("0.33", 1 / 3, 0.01)).toBe(true);
    expect(checkNumeric("0.3", 1 / 3, 0.01)).toBe(false);
    expect(checkNumeric("1/3", 1 / 3, 0)).toBe(true);
  });
});

describe("checkMcq / checkOrder", () => {
  it("works", () => {
    expect(checkMcq(2, 2)).toBe(true);
    expect(checkMcq(null, 0)).toBe(false);
    expect(checkOrder([0, 1, 2])).toBe(true);
    expect(checkOrder([1, 0, 2])).toBe(false);
  });
});

describe("seededShuffle", () => {
  it("is a deterministic permutation that is never already solved", () => {
    for (const seed of ["a", "b", "lesson-1:3", "xyz"]) {
      const s = seededShuffle(4, seed);
      expect(s).toEqual(seededShuffle(4, seed));
      expect([...s].sort()).toEqual([0, 1, 2, 3]);
      expect(checkOrder(s)).toBe(false);
    }
  });
});
