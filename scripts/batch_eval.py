#!/usr/bin/env python3
"""Batch-evaluate JSONL rows against a RubricLens deployment and report
agreement with human preference labels (accuracy + Cohen's kappa).

Row format: {"prompt", "responseA", "responseB", "human_preference": "A"|"B"|"tie"}
"""
import argparse
import json
import sys
import urllib.error
import urllib.request
from collections import Counter

LABELS = ("A", "B", "tie")


def direction(pref):
    """Map a -3..3 preference (negative = A better) to 'A' / 'B' / 'tie'."""
    return "A" if pref < 0 else "B" if pref > 0 else "tie"


def normalize_label(label):
    s = str(label).strip().lower()
    if s in ("a", "b"):
        return s.upper()
    if s in ("tie", "t", "0", "equal"):
        return "tie"
    raise ValueError(f"unknown human_preference label: {label!r}")


def accuracy(human, model):
    if not human or len(human) != len(model):
        raise ValueError("label lists must be equal-length and non-empty")
    return sum(h == m for h, m in zip(human, model)) / len(human)


def cohens_kappa(rater1, rater2, labels=LABELS):
    """kappa = (p_o - p_e) / (1 - p_e) over the given label set."""
    if not rater1 or len(rater1) != len(rater2):
        raise ValueError("rating lists must be equal-length and non-empty")
    n = len(rater1)
    p_o = sum(a == b for a, b in zip(rater1, rater2)) / n
    c1, c2 = Counter(rater1), Counter(rater2)
    p_e = sum((c1[l] / n) * (c2[l] / n) for l in labels)
    if p_e == 1:  # both raters constant and identical
        return 1.0 if p_o == 1 else 0.0
    return (p_o - p_e) / (1 - p_e)


def fake_judge(row):
    """Offline stand-in: prefers the longer response (a naive length-bias judge)."""
    la, lb = len(row["responseA"]), len(row["responseB"])
    if abs(la - lb) <= 2:
        return 0
    return -2 if la > lb else 2


def call_judge(url, row, timeout=120):
    body = json.dumps({k: row[k] for k in ("prompt", "responseA", "responseB")}).encode()
    req = urllib.request.Request(
        url.rstrip("/") + "/api/evaluate", data=body, headers={"content-type": "application/json"}
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.load(resp)["preference"]


def load_rows(path):
    with open(path, encoding="utf-8") as f:
        return [json.loads(line) for line in f if line.strip()]


def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("file", help="JSONL file with labelled rows")
    p.add_argument("--url", help="Deployed RubricLens base URL, e.g. https://x.workers.dev")
    p.add_argument("--dry-run", action="store_true", help="use a fake offline judge (no network)")
    args = p.parse_args(argv)
    if not args.dry_run and not args.url:
        p.error("--url is required unless --dry-run is set")

    rows = load_rows(args.file)
    human, model = [], []
    for i, row in enumerate(rows, 1):
        try:
            pref = fake_judge(row) if args.dry_run else call_judge(args.url, row)
        except (urllib.error.URLError, KeyError, ValueError) as e:
            print(f"row {i}: skipped ({e})", file=sys.stderr)
            continue
        h, m = normalize_label(row["human_preference"]), direction(pref)
        human.append(h)
        model.append(m)
        print(f"row {i}: human={h:<3} model={m:<3} {'ok' if h == m else 'MISMATCH'}")

    if not human:
        print("no rows evaluated", file=sys.stderr)
        return 1
    print(f"\nEvaluated {len(human)}/{len(rows)} rows{' (dry-run, fake judge)' if args.dry_run else ''}")
    print(f"Accuracy (A/B/tie): {accuracy(human, model):.3f}")
    print(f"Cohen's kappa:      {cohens_kappa(human, model):.3f}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
