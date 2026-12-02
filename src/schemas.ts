import { z } from "zod";
import { LIMITS, SCORE_MAX, SCORE_MIN } from "./config";

export const criterionSchema = z.object({
  name: z.string().trim().min(1).max(LIMITS.criterionNameChars),
  description: z.string().trim().max(LIMITS.criterionDescChars).default(""),
  weight: z.number().positive().max(100),
});
export type Criterion = z.infer<typeof criterionSchema>;

export const rubricSchema = z
  .array(criterionSchema)
  .min(1)
  .max(LIMITS.maxCriteria)
  .refine((r) => new Set(r.map((c) => c.name.toLowerCase())).size === r.length, {
    message: "Criterion names must be unique",
  });

export const evaluateRequestSchema = z.object({
  prompt: z.string().trim().min(1).max(LIMITS.promptChars),
  responseA: z.string().trim().min(1).max(LIMITS.responseChars),
  responseB: z.string().trim().min(1).max(LIMITS.responseChars),
  rubric: rubricSchema.optional(),
  /** Also judge with A/B swapped and report position-bias consistency. */
  swap: z.boolean().optional().default(false),
});
export type EvaluateRequest = z.infer<typeof evaluateRequestSchema>;

const score = z.number().int().min(SCORE_MIN).max(SCORE_MAX);

/** Shape the LLM must return. */
export const judgeOutputSchema = z.object({
  criteria: z
    .array(
      z.object({
        name: z.string(),
        scoreA: score,
        scoreB: score,
        rationale: z.string().default(""),
      }),
    )
    .min(1),
  /** -3 = A much better ... 0 = tie ... +3 = B much better. */
  preference: z.number().int().min(-3).max(3),
  justification: z.string().min(1),
});
export type JudgeOutput = z.infer<typeof judgeOutputSchema>;
