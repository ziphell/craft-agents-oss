"""Reproduce the measurements in RESULTS.md against an exported ONNX model.

    python evaluate.py cluener  --run electra-kd
    python evaluate.py pii-bench --run electra-kd
    python evaluate.py real     --run electra-kd
    python evaluate.py prod     --run electra-kd

`--min-len 2 --longest-per-start` turns on the two decoding fixes for the fragment
spans the model emits on real documents; the defaults match the numbers in
RESULTS.md, which were measured without them.
"""
from __future__ import annotations

import argparse
import json
import re
import time
import unicodedata  # noqa: F401  (kept for parity with ad-hoc scripts)

import numpy as np
from transformers import AutoTokenizer

from common import (CLUENER_TYPE, CORPORA, DATA, LABELS, ONNX, load_onnx,
                    onnx_tag, overlap, score, tidy)

RE_STRUCTURED = [
    ("phone", re.compile(r"(?<!\d)(?:1[3-9]\d{9}|0\d{2,3}-\d{7,8})(?!\d)")),
    ("email", re.compile(r"[A-Za-z0-9_.+\-]+@[A-Za-z0-9\-]+(?:\.[A-Za-z0-9\-]+)+")),
    ("id_number", re.compile(r"(?<!\d)\d{17}[\dXx](?!\d)")),
    ("account", re.compile(r"(?<!\d)\d{16,19}(?!\d)")),
]


def load_model(run: str, which: str = "model_int8.onnx"):
    path = ONNX / run / which
    if not path.exists():
        raise SystemExit(f"missing {path}; run: python export_onnx.py --run {run}")
    tokenizer = AutoTokenizer.from_pretrained(ONNX / run)
    return load_onnx(path), tokenizer


def tag(text, session, tokenizer, min_len: int, longest: bool):
    spans = onnx_tag(session, tokenizer, LABELS, text)
    return tidy(spans, text, min_len=min_len, longest_per_start=longest)


def cmd_cluener(args) -> None:
    import pyarrow.parquet as pq

    path = CORPORA / "cluener-dev.parquet"
    if not path.exists():
        raise SystemExit("run: python fetch_corpora.py --cluener")
    table = pq.read_table(path)
    rows = [
        {"text": table.column("text")[i].as_py(),
         "entities": table.column("entities")[i].as_py() or []}
        for i in range(table.num_rows)
    ]
    session, tokenizer = load_model(args.run, args.weights)
    stats = {t: [0, 0, 0] for t in ("person", "address", "organization")}
    started = time.time()
    for r in rows:
        text = r["text"]
        spans = tag(text, session, tokenizer, args.min_len, args.longest_per_start)
        used = set()
        for e in r["entities"]:
            typ = CLUENER_TYPE.get(e["label"])
            if not typ:
                continue
            stats[typ][2] += 1
            for k, (s, en, t) in enumerate(spans):
                if k not in used and t == typ and overlap((s, en), (e["start_offset"], e["end_offset"])) > 0:
                    used.add(k)
                    stats[typ][0] += 1
                    break
        for s, en, t in spans:
            if t in stats:
                stats[t][1] += 1
    print(f"\n### CLUENER2020 dev ({len(rows)} sentences, {time.time() - started:.1f}s)  run={args.run}")
    print(f"{'type':<15}{'gold':>6}{'pred':>6}{'P':>8}{'R':>8}{'F1':>8}")
    tot = [0, 0, 0]
    for typ, (tp, pred, gold) in stats.items():
        p, r, f = score((tp, pred, gold))
        tot = [tot[0] + tp, tot[1] + pred, tot[2] + gold]
        print(f"{typ:<15}{gold:>6}{pred:>6}{p:>8.3f}{r:>8.3f}{f:>8.3f}")
    p, r, f = score(tuple(tot))
    print(f"{'MICRO':<15}{tot[2]:>6}{tot[1]:>6}{p:>8.3f}{r:>8.3f}{f:>8.3f}")


def cmd_pii_bench(args) -> None:
    rows = json.loads((CORPORA / "pii-bench-eval.json").read_text(encoding="utf-8"))
    session, tokenizer = load_model(args.run, args.weights)
    tp = pred = gold = 0
    started = time.time()
    for r in rows:
        text = r["text"]
        spans = tag(text, session, tokenizer, args.min_len, args.longest_per_start)
        names = [(e["start"], e["end"]) for e in r["entities"] if e["type"] == "person"]
        got = [(s, en) for s, en, t in spans if t == "person"]
        used = set()
        for g in names:
            for k, p in enumerate(got):
                if k not in used and overlap(g, p) > 0:
                    used.add(k)
                    tp += 1
                    break
        gold += len(names)
        pred += len(got)
    p, r, f = score((tp, pred, gold))
    chars = sum(len(r["text"]) for r in rows)
    print(f"\n### pii-bench-zh eval ({len(rows)} docs, {chars} chars, "
          f"{chars / (time.time() - started):.0f} chars/s)  run={args.run}")
    print(f"person  P={p:.3f} R={r:.3f} F1={f:.3f}")


def cmd_real(args) -> None:
    gold = json.loads((DATA / "real" / "gold.json").read_text(encoding="utf-8"))
    session, tokenizer = load_model(args.run, args.weights)
    totals = {"person": [0, 0], "organization": [0, 0], "other": [0, 0]}
    for name, spec in gold.items():
        if name.startswith("_"):
            continue
        text = (DATA / "real" / f"{name}.txt").read_text(encoding="utf-8")
        spans = tag(text, session, tokenizer, args.min_len, args.longest_per_start)
        for typ, pat in RE_STRUCTURED:
            for m in pat.finditer(text):
                spans.append((m.start(), m.end(), typ))
        print(f"\n=== {name} ({len(text)} 字, {len(spans)} spans)")
        for kind in ("person", "organization", "other"):
            hit, miss = 0, []
            for g in spec.get(kind, []):
                if any(g in text[s:e] or text[s:e] in g for s, e, _ in spans):
                    hit += 1
                else:
                    miss.append(g)
            totals[kind][0] += hit
            totals[kind][1] += len(spec.get(kind, []))
            print(f"  {kind:<13} {hit}/{len(spec.get(kind, []))}" + (f"  漏={miss}" if miss else ""))
        names = [text[s:e] for s, e, t in spans if t in ("person", "organization")]
        print(f"  标出：{names}")
    print("\n=== 汇总")
    for kind, (hit, total) in totals.items():
        print(f"  {kind:<13} {hit}/{total} = {hit / total if total else 0:.3f}")


def cmd_prod(args) -> None:
    import psutil

    proc = psutil.Process()
    before = proc.memory_info().rss / 1e6
    started = time.time()
    session, tokenizer = load_model(args.run, args.weights)
    load_ms = (time.time() - started) * 1000
    after = proc.memory_info().rss / 1e6

    docs = json.loads((DATA / "real" / "gold.json").read_text(encoding="utf-8"))
    sample = "".join(
        (DATA / "real" / f"{name}.txt").read_text(encoding="utf-8")
        for name in docs if not name.startswith("_")
    )
    text = (sample * 20)[:40000]
    started = time.time()
    for i in range(0, len(text), 400):
        onnx_tag(session, tokenizer, LABELS, text[i:i + 400])
    full_ms = (time.time() - started) * 1000

    started = time.time()
    for i in range(0, 2000, 400):
        onnx_tag(session, tokenizer, LABELS, text[i:i + 400])
    inc_ms = (time.time() - started) * 1000

    path = ONNX / args.run / args.weights
    print(f"\n### {args.run} / {args.weights}")
    print(f"  size      {path.stat().st_size / 1e6:.1f} MB")
    print(f"  cold load {load_ms:.0f} ms")
    print(f"  RSS       +{after - before:.0f} MB")
    print(f"  40k chars {full_ms:.0f} ms ({len(text) / full_ms * 1000:.0f} chars/s)")
    print(f"  2k delta  {inc_ms:.0f} ms")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("command", choices=("cluener", "pii-bench", "real", "prod"))
    ap.add_argument("--run", required=True)
    ap.add_argument("--weights", default="model_int8.onnx")
    ap.add_argument("--min-len", type=int, default=1)
    ap.add_argument("--longest-per-start", action="store_true")
    args = ap.parse_args()
    {"cluener": cmd_cluener, "pii-bench": cmd_pii_bench,
     "real": cmd_real, "prod": cmd_prod}[args.command](args)


if __name__ == "__main__":
    main()
