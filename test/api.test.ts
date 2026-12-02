import { describe, expect, it, vi } from "vitest";
import app from "../src/index";
import { DEFAULT_RUBRIC } from "../src/rubric";

const good = (pref = 2) =>
  JSON.stringify({
    criteria: DEFAULT_RUBRIC.map((c) => ({ name: c.name, scoreA: 4, scoreB: 8, rationale: "r" })),
    preference: pref,
    justification: "B is more correct.",
  });

function env(...replies: unknown[]) {
  const run = vi.fn();
  for (const r of replies) run.mockResolvedValueOnce(r);
  return { env: { AI: { run } }, run };
}

const post = (e: object, body: unknown) =>
  app.request(
    "/api/evaluate",
    { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) },
    e,
  );
const valid = { prompt: "p", responseA: "a", responseB: "b" };

describe("GET endpoints", () => {
  it("health and default rubric", async () => {
    const { env: e } = env();
    expect((await (await app.request("/api/health", {}, e)).json()) as { status: string }).toMatchObject({ status: "ok" });
    const r = (await (await app.request("/api/rubric/default", {}, e)).json()) as { rubric: unknown[] };
    expect(r.rubric).toHaveLength(5);
  });
});

describe("POST /api/evaluate", () => {
  it("returns a structured result", async () => {
    const { env: e, run } = env({ response: good() });
    const res = await post(e, valid);
    expect(res.status).toBe(200);
    const j = (await res.json()) as any;
    expect(j.totals).toEqual({ A: 4, B: 8 });
    expect(j.preference).toBe(2);
    expect(j.preferenceLabel).toBe("B better");
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("400s on invalid input with zod details", async () => {
    const { env: e, run } = env();
    const res = await post(e, { prompt: "", responseA: "a" });
    expect(res.status).toBe(400);
    const j = (await res.json()) as any;
    expect(j.details.fieldErrors.prompt).toBeDefined();
    expect(j.details.fieldErrors.responseB).toBeDefined();
    expect(run).not.toHaveBeenCalled();
  });

  it("400s on oversize input and non-JSON body", async () => {
    const { env: e } = env();
    expect((await post(e, { ...valid, responseA: "x".repeat(12001) })).status).toBe(400);
    const res = await app.request("/api/evaluate", { method: "POST", body: "nope" }, e);
    expect(res.status).toBe(400);
  });

  it("repairs malformed JSON with one retry", async () => {
    const { env: e, run } = env({ response: "Here you go: {not json" }, { response: "```json\n" + good(-1) + "\n```" });
    const res = await post(e, valid);
    expect(res.status).toBe(200);
    expect(run).toHaveBeenCalledTimes(2);
    const repairMsgs = (run.mock.calls[1] as any)[1].messages;
    expect(repairMsgs.at(-1).content).toMatch(/valid JSON/);
  });

  it("502s when the model keeps failing", async () => {
    const { env: e, run } = env({ response: "garbage" }, { response: '{"preference": 9}' });
    const res = await post(e, valid);
    expect(res.status).toBe(502);
    expect(((await res.json()) as any).error).toMatch(/invalid JSON/);
    expect(run).toHaveBeenCalledTimes(2);
  });

  it("502s when the AI binding throws", async () => {
    const run = vi.fn().mockRejectedValue(new Error("boom"));
    expect((await post({ AI: { run } }, valid)).status).toBe(502);
  });

  it("swap check reports position-bias consistency", async () => {
    // Second call is on swapped inputs: model says A(=original B) better => original B better => consistent.
    const { env: e } = env({ response: good(2) }, { response: good(-2) });
    const j = (await (await post(e, { ...valid, swap: true })).json()) as any;
    expect(j.positionBias).toMatchObject({ consistent: true, swappedPreference: 2 });
  });

  it("swap check flags inconsistency", async () => {
    const { env: e } = env({ response: good(2) }, { response: good(2) });
    const j = (await (await post(e, { ...valid, swap: true })).json()) as any;
    expect(j.positionBias.consistent).toBe(false);
  });
});
