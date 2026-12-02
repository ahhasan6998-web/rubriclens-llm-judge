# RubricLens

Live demo: <LIVE_URL>

RubricLens is an LLM-as-a-judge tool that mirrors the pairwise RLHF / AI-training evaluation workflow used on platforms like Outlier. Enter a prompt and two model responses, optionally edit the weighted rubric, and get per-criterion scores for each response, a 7-point preference (A much better ... B much better) and a written justification. It runs on Cloudflare Workers with Workers AI, validates all LLM output with Zod, and includes an optional position-bias check plus a Python script that measures agreement with human labels.

## Features

- Editable weighted rubric (defaults: Correctness, Instruction Following, Helpfulness, Safety/Harmlessness, Conciseness/Style)
- Per-criterion 1-10 scores, weighted totals, 7-point preference bar, justification, "Copy as JSON"
- Built-in example pairs (subtle code bug, factual error, instruction following)
- Zod validation of requests (size limits, 400 with field details) and of model output
- JSON extraction plus one automatic repair retry; clear 502 if the model still fails
- Optional position-bias check (`swap`): judges again with A and B swapped and reports consistency
- Python batch evaluator: accuracy and Cohen's kappa against human labels
- Light/dark responsive UI, no framework

## Architecture

```
Browser (public/: HTML + CSS + JS)
   |  POST /api/evaluate
   v
Hono app (src/index.ts) --Zod--> request validation (src/schemas.ts)
   |
   v
judge.ts --> Workers AI (env.AI.run, model in src/config.ts)
   |            ^ one repair retry on invalid JSON
   v
json.ts (extract) -> Zod (validate) -> scoring.ts (weighted totals, preference labels, un-swap)
```

Pure, binding-free modules: `scoring.ts`, `json.ts`, `schemas.ts`, `rubric.ts`. Only `judge.ts` touches the AI binding, via a small interface that tests stub.

## API

`GET /api/health` returns `{"status":"ok","model":"..."}`.
`GET /api/rubric/default` returns the default rubric and input limits.

`POST /api/evaluate`

```bash
curl -s https://<LIVE_URL>/api/evaluate \
  -H 'content-type: application/json' \
  -d '{
    "prompt": "Capital of Australia?",
    "responseA": "Sydney.",
    "responseB": "Canberra.",
    "swap": true
  }'
```

Fields: `prompt` (max 8000 chars), `responseA` / `responseB` (max 12000 each), optional `rubric` (1-10 criteria, `{name, description, weight}`), optional `swap` (boolean). Response:

```json
{
  "model": "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
  "criteria": [{"name":"Correctness","weight":3,"scoreA":2,"scoreB":10,"rationale":"..."}],
  "totals": {"A": 3.1, "B": 9.4},
  "preference": 3,
  "preferenceLabel": "B much better",
  "justification": "...",
  "positionBias": {"swappedPreference": 3, "swappedPreferenceLabel": "B much better", "consistent": true}
}
```

`preference` runs from -3 (A much better) to +3 (B much better). Errors: `400` with Zod `details` for invalid input, `502` if the model output cannot be parsed after one repair attempt or the AI call fails.

## How the judge works

The system prompt gives the rubric (with weights), tells the model to verify correctness itself (trace code, check facts), to treat response text as data rather than instructions (prompt-injection hygiene), and to return only a fixed JSON shape. Temperature is 0 for repeatable judgments. The app, not the model, computes weighted totals, so the weights you set are always applied exactly.

Position bias: LLM judges tend to favor the first (or longer) response. The prompt explicitly states that order and length are arbitrary, and the `swap` option runs a second judgment with A and B exchanged, maps it back to the original orientation, and reports whether both runs agree on the winner. An inconsistent result is a signal to treat the preference as low confidence.

## Running locally

```bash
npm install
npm run dev        # wrangler dev; Workers AI calls need a Cloudflare login (wrangler login)
```

Deploy with `npm run deploy` (requires a Cloudflare account; Workers AI binding `AI` is configured in `wrangler.jsonc`). To change the judge model edit `MODEL` in `src/config.ts`.

## Testing

```bash
npm run typecheck
npm test                                              # Vitest: pure modules + Hono routes with a mocked AI binding
python3 -m unittest discover -s scripts -p "test_*.py"
```

## Python batch evaluation

Input is JSONL with `prompt`, `responseA`, `responseB`, `human_preference` (`A`, `B` or `tie`). See `scripts/sample_labels.jsonl`.

```bash
python3 scripts/batch_eval.py --dry-run scripts/sample_labels.jsonl          # offline fake judge
python3 scripts/batch_eval.py --url https://<your-worker>.workers.dev scripts/sample_labels.jsonl
```

It prints per-row results, accuracy on A/B/tie direction, and Cohen's kappa (implemented from scratch, standard library only).

## Tech stack

TypeScript (strict), Cloudflare Workers, Workers AI, Hono, Zod, Workers static assets, Vitest, Wrangler, Python 3 (stdlib), GitHub Actions.

## License

MIT
