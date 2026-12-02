"use strict";
const $ = (id) => document.getElementById(id);
let rubric = [];
let last = null;

const EXAMPLES = [
  {
    prompt: "Write a Python function `is_palindrome(s)` that returns True if s is a palindrome, ignoring case and non-alphanumeric characters.",
    a: "def is_palindrome(s):\n    cleaned = [c.lower() for c in s if c.isalnum()]\n    return cleaned == cleaned[::-1]",
    b: "def is_palindrome(s):\n    cleaned = ''.join(c.lower() for c in s if c.isalnum())\n    for i in range(len(cleaned) // 2):\n        if cleaned[i] != cleaned[len(cleaned) - i]:\n            return False\n    return True",
  },
  {
    prompt: "What is the capital of Australia, and why is it not Sydney?",
    a: "The capital of Australia is Sydney, the largest and most famous city, home to the Opera House and the federal parliament.",
    b: "The capital is Canberra. Sydney is the largest city, but when the colonies federated in 1901, Sydney and Melbourne rivalled each other, so Canberra was purpose-built between them as a compromise capital.",
  },
  {
    prompt: "Explain what an API is in exactly two sentences, without using the word 'interface'.",
    a: "An API is a set of rules that lets one piece of software talk to another. For example, a weather app calls a weather service's API to fetch the latest forecast data.",
    b: "An API (Application Programming Interface) is a contract that defines how software components interact. It specifies the requests you can make, the data formats used, and the responses you will receive. APIs are used everywhere, from web services to operating systems, and they make it much easier to build complex systems by hiding implementation details.",
  },
];
let exIdx = 0;

function renderRubric() {
  const root = $("rubric");
  root.textContent = "";
  rubric.forEach((c, i) => {
    const row = document.createElement("div");
    row.className = "crit";
    const mk = (type, val, cls, key, ph) => {
      const el = document.createElement("input");
      el.type = type; el.value = val; el.className = cls; el.placeholder = ph;
      if (type === "number") { el.min = "0.1"; el.step = "0.5"; }
      el.addEventListener("input", () => { rubric[i][key] = type === "number" ? parseFloat(el.value) : el.value; });
      return el;
    };
    const rm = document.createElement("button");
    rm.type = "button"; rm.textContent = "×"; rm.title = "Remove";
    rm.addEventListener("click", () => { rubric.splice(i, 1); renderRubric(); });
    row.append(mk("text", c.name, "name", "name", "Name"), mk("text", c.description, "desc", "description", "Description"), mk("number", c.weight, "w", "weight", "Weight"), rm);
    root.append(row);
  });
}

async function loadRubric() {
  const res = await fetch("/api/rubric/default");
  rubric = (await res.json()).rubric;
  renderRubric();
}

function setStatus(msg, err) { const s = $("status"); s.textContent = msg; s.className = err ? "err" : ""; }

function cell(tag, text, cls) { const el = document.createElement(tag); el.textContent = text; if (cls) el.className = cls; return el; }

function renderResults(r) {
  const t = $("scores");
  t.textContent = "";
  const head = document.createElement("tr");
  ["Criterion", "Weight", "A", "B", "Rationale"].forEach((h, i) => head.append(cell("th", h, i === 1 || i === 2 || i === 3 ? "n" : "")));
  t.append(head);
  r.criteria.forEach((c) => {
    const tr = document.createElement("tr");
    tr.append(cell("td", c.name), cell("td", String(c.weight), "n"), cell("td", String(c.scoreA), "n"), cell("td", String(c.scoreB), "n"), cell("td", c.rationale, "small"));
    t.append(tr);
  });
  const tot = document.createElement("tr");
  tot.className = "total";
  tot.append(cell("td", "Weighted total (1-10)"), cell("td", ""), cell("td", r.totals.A.toFixed(2), "n"), cell("td", r.totals.B.toFixed(2), "n"), cell("td", ""));
  t.append(tot);
  $("marker").style.left = ((r.preference + 3) / 6) * 100 + "%";
  $("prefLabel").textContent = r.preferenceLabel;
  $("bias").textContent = r.positionBias
    ? (r.positionBias.consistent ? "Position-bias check: consistent" : "Position-bias check: INCONSISTENT") + " (swapped run: " + r.positionBias.swappedPreferenceLabel + ")"
    : "";
  $("justification").textContent = r.justification;
  $("results").hidden = false;
}

$("run").addEventListener("click", async () => {
  const btn = $("run");
  btn.disabled = true;
  setStatus("Judging... this can take 10-30 seconds.");
  try {
    const res = await fetch("/api/evaluate", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ prompt: $("prompt").value, responseA: $("respA").value, responseB: $("respB").value, rubric, swap: $("swap").checked }),
    });
    const data = await res.json();
    if (!res.ok) {
      const fe = data.details && data.details.fieldErrors;
      throw new Error(data.error + (fe ? ": " + Object.entries(fe).map(([k, v]) => k + " " + v.join(", ")).join("; ") : ""));
    }
    last = data;
    renderResults(data);
    setStatus("");
  } catch (e) {
    setStatus(e.message, true);
  } finally {
    btn.disabled = false;
  }
});

$("loadExample").addEventListener("click", () => {
  const e = EXAMPLES[exIdx++ % EXAMPLES.length];
  $("prompt").value = e.prompt; $("respA").value = e.a; $("respB").value = e.b;
});
$("addCrit").addEventListener("click", () => { rubric.push({ name: "", description: "", weight: 1 }); renderRubric(); });
$("resetRubric").addEventListener("click", loadRubric);
$("copy").addEventListener("click", async () => {
  if (!last) return;
  try { await navigator.clipboard.writeText(JSON.stringify(last, null, 2)); setStatus("Copied JSON to clipboard."); }
  catch { setStatus("Clipboard unavailable in this browser.", true); }
});

loadRubric().catch(() => setStatus("Could not load default rubric.", true));
