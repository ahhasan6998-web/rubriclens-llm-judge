/**
 * Workers AI model used as the judge. Swap for any text-generation model id
 * from https://developers.cloudflare.com/workers-ai/models/ (e.g. a smaller/faster one).
 */
export const MODEL = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";

export const LIMITS = {
  /** Max characters for prompt, and for each response. */
  promptChars: 8000,
  responseChars: 12000,
  maxCriteria: 10,
  criterionNameChars: 60,
  criterionDescChars: 400,
} as const;

/** Scores are integers on this inclusive scale. */
export const SCORE_MIN = 1;
export const SCORE_MAX = 10;
