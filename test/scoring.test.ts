import { describe, expect, it } from "vitest";
import { extractJson } from "../src/json";
import { alignCriteria, preferenceFromTotals, preferenceLabel, unswap, weightedTotal } from "../src/scoring";

describe("weightedTotal", () => {
  it("normalises weights", () => {
    expect(weightedTotal([10, 0], [3, 1])).toBe(7.5);
    expect(weightedTotal([6, 6, 6], [1, 5, 9])).toBe(6);
  });
  it("rejects bad input", () => {
    expect(() => weightedTotal([], [])).toThrow();
    expect(() => weightedTotal([1], [0])).toThrow();
    expect(() => weightedTotal([1, 2], [1])).toThrow();
  });
});

describe("preference mapping", () => {
  it("labels all 7 points and clamps", () => {
    expect(preferenceLabel(-3)).toBe("A much better");
    expect(preferenceLabel(0)).toBe("Tie");
    expect(preferenceLabel(1)).toBe("B slightly better");
    expect(preferenceLabel(3)).toBe("B much better");
    expect(preferenceLabel(9)).toBe("B much better");
  });
  it("derives preference from totals", () => {
    expect(preferenceFromTotals(7, 7.1)).toBe(0);
    expect(preferenceFromTotals(5, 5.8)).toBe(1);
    expect(preferenceFromTotals(8, 5.9)).toBe(-2);
    expect(preferenceFromTotals(9, 2)).toBe(-3);
  });
});

describe("alignCriteria / unswap", () => {
  const rubric = [{ name: "Correctness", description: "", weight: 2 }];
  it("matches names case-insensitively and attaches weight", () => {
    const out = alignCriteria(rubric, [{ name: "correctness", scoreA: 3, scoreB: 8, rationale: "x" }]);
    expect(out[0]).toMatchObject({ name: "Correctness", weight: 2, scoreA: 3, scoreB: 8 });
  });
  it("throws on a missing criterion", () => {
    expect(() => alignCriteria(rubric, [])).toThrow(/Correctness/);
  });
  it("unswaps scores and preference", () => {
    const out = unswap([{ name: "c", weight: 1, scoreA: 2, scoreB: 9, rationale: "" }], 2);
    expect(out.criteria[0]).toMatchObject({ scoreA: 9, scoreB: 2 });
    expect(out.preference).toBe(-2);
    expect(unswap([], 0).preference).toBe(0);
  });
});

describe("extractJson", () => {
  it("parses plain JSON", () => expect(extractJson('{"a":1}')).toEqual({ a: 1 }));
  it("handles fences and prose", () => {
    expect(extractJson('Sure!\n```json\n{"a":{"b":2}}\n```\nDone')).toEqual({ a: { b: 2 } });
  });
  it("ignores braces inside strings", () => {
    expect(extractJson('{"s":"} { \\" }","n":1}')).toEqual({ s: '} { " }', n: 1 });
  });
  it("throws without an object or when unterminated", () => {
    expect(() => extractJson("no json")).toThrow();
    expect(() => extractJson('{"a":1')).toThrow();
  });
});
