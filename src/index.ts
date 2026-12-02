import { Hono } from "hono";
import { LIMITS, MODEL } from "./config";
import { judge, JudgeError, type AiBinding } from "./judge";
import { DEFAULT_RUBRIC } from "./rubric";
import { evaluateRequestSchema } from "./schemas";
import { preferenceLabel, sign, unswap, weightedTotal } from "./scoring";

export interface Env {
  AI: AiBinding;
  ASSETS?: Fetcher;
}

const app = new Hono<{ Bindings: Env }>();

app.get("/api/health", (c) => c.json({ status: "ok", model: MODEL }));
app.get("/api/rubric/default", (c) => c.json({ rubric: DEFAULT_RUBRIC, limits: LIMITS }));

app.post("/api/evaluate", async (c) => {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "Request body must be valid JSON" }, 400);
  }
  const parsed = evaluateRequestSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: "Invalid request", details: parsed.error.flatten() }, 400);
  }
  const { prompt, responseA, responseB, swap } = parsed.data;
  const rubric = parsed.data.rubric ?? DEFAULT_RUBRIC;

  try {
    const main = await judge(c.env.AI, prompt, responseA, responseB, rubric);
    const weights = main.criteria.map((x) => x.weight);
    const result: Record<string, unknown> = {
      model: MODEL,
      criteria: main.criteria,
      totals: {
        A: weightedTotal(main.criteria.map((x) => x.scoreA), weights),
        B: weightedTotal(main.criteria.map((x) => x.scoreB), weights),
      },
      preference: main.preference,
      preferenceLabel: preferenceLabel(main.preference),
      justification: main.justification,
    };
    if (swap) {
      const second = await judge(c.env.AI, prompt, responseB, responseA, rubric);
      const back = unswap(second.criteria, second.preference);
      result.positionBias = {
        swappedPreference: back.preference,
        swappedPreferenceLabel: preferenceLabel(back.preference),
        consistent: sign(back.preference) === sign(main.preference),
      };
    }
    return c.json(result);
  } catch (err) {
    if (err instanceof JudgeError) return c.json({ error: err.message }, 502);
    return c.json({ error: "Upstream model call failed", detail: (err as Error).message.slice(0, 300) }, 502);
  }
});

app.all("/api/*", (c) => c.json({ error: "Not found" }, 404));

export default app;
