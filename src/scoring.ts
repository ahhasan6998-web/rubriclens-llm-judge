import type { Criterion } from "./schemas";

export interface CriterionScore {
  name: string;
  weight: number;
  scoreA: number;
  scoreB: number;
  rationale: string;
}

export type PreferenceLabel =
  | "A much better"
  | "A better"
  | "A slightly better"
  | "Tie"
  | "B slightly better"
  | "B better"
  | "B much better";

const LABELS: PreferenceLabel[] = [
  "A much better",
  "A better",
  "A slightly better",
  "Tie",
  "B slightly better",
  "B better",
  "B much better",
];

/** Weighted average of scores (weights are normalised), rounded to 2 dp. */
export function weightedTotal(scores: number[], weights: number[]): number {
  if (scores.length !== weights.length || scores.length === 0) {
    throw new Error("scores and weights must be equal-length and non-empty");
  }
  const sum = weights.reduce((a, b) => a + b, 0);
  if (sum <= 0) throw new Error("weights must sum to a positive number");
  const total = scores.reduce((acc, s, i) => acc + s * (weights[i] as number), 0) / sum;
  return Math.round(total * 100) / 100;
}

/** Map a -3..3 preference to its 7-point label. */
export function preferenceLabel(pref: number): PreferenceLabel {
  const clamped = Math.max(-3, Math.min(3, Math.round(pref)));
  return LABELS[clamped + 3] as PreferenceLabel;
}

/** Derive a -3..3 preference from the weighted-total gap (B - A, 1..10 scale). */
export function preferenceFromTotals(totalA: number, totalB: number): number {
  const diff = totalB - totalA;
  const mag = Math.abs(diff);
  const level = mag < 0.35 ? 0 : mag < 1.25 ? 1 : mag < 2.5 ? 2 : 3;
  return diff < 0 ? -level : level;
}

export function sign(n: number): -1 | 0 | 1 {
  return n > 0 ? 1 : n < 0 ? -1 : 0;
}

/** Attach rubric weights and align model criteria to rubric order (case-insensitive). */
export function alignCriteria(
  rubric: Criterion[],
  modelCriteria: { name: string; scoreA: number; scoreB: number; rationale: string }[],
): CriterionScore[] {
  const byName = new Map(modelCriteria.map((c) => [c.name.trim().toLowerCase(), c]));
  return rubric.map((r) => {
    const m = byName.get(r.name.toLowerCase());
    if (!m) throw new Error(`Model output is missing criterion "${r.name}"`);
    return { name: r.name, weight: r.weight, scoreA: m.scoreA, scoreB: m.scoreB, rationale: m.rationale };
  });
}

/** Re-express a judgment made on swapped inputs in the original A/B orientation. */
export function unswap(criteria: CriterionScore[], preference: number) {
  return {
    criteria: criteria.map((c) => ({ ...c, scoreA: c.scoreB, scoreB: c.scoreA })),
    preference: preference === 0 ? 0 : -preference,
  };
}
