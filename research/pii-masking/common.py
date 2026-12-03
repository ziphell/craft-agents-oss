"""Shared paths, model I/O and span decoding for the PII-masking experiments.

Everything under `.work/` is generated and git-ignored; `data/` holds the small
artifacts worth committing (the real-document corpus and its hand-checked gold).
"""
from __future__ import annotations

import json
import os
from pathlib import Path

HERE = Path(__file__).resolve().parent
WORK = Path(os.environ.get("PII_WORK", HERE / ".work"))
CORPORA = WORK / "corpora"
RUNS = WORK / "models"
ONNX = WORK / "onnx"
DATA = HERE / "data"

# The one weight that ships with the repository (12.3 MB, Apache-2.0 upstream).
# Imports resolve here when `.work/onnx/<run>` has not been built locally, so a
# fresh clone can evaluate without downloading or retraining anything.
SHIPPED = HERE / "models"


def resolve_onnx(run: str, weights: str = "model_int8.onnx") -> Path:
    """`<work>/onnx/<run>/<weights>` if present, else the committed copy."""
    for base in (ONNX, SHIPPED):
        path = base / run / weights
        if path.exists():
            return path
    raise SystemExit(
        f"no {weights} for run '{run}'\n"
        f"looked in {ONNX / run} and {SHIPPED / run}\n"
        f"build it with: python export_onnx.py --run {run}"
    )

# A span never legitimately starts or ends with these.
PUNCT = " \t\n\r，。、；：！？,.;:!?()（）「」\"'·-—"

TYPES = ("person", "address", "organization")
LABELS = ["O"] + [f"{p}-{t}" for t in TYPES for p in ("B", "I", "E", "S")]
L2I = {label: i for i, label in enumerate(LABELS)}

# CLUENER's label set, folded onto the three types this project predicts.
CLUENER_TYPE = {
    "name": "person",
    "address": "address",
    "company": "organization",
    "organization": "organization",
    "government": "organization",
}

# pii-bench-zh's types, folded the same way.
PIIBENCH_TYPE = {"person": "person", "address": "address"}


def ensure_dirs() -> None:
    for d in (WORK, CORPORA, RUNS, ONNX):
        d.mkdir(parents=True, exist_ok=True)


# ---------------------------------------------------------------- labels


def char_labels(text: str, entities: list[dict], mapping: dict[str, str]) -> list[str]:
    """Character-level BIOES from a list of `{start_offset,end_offset,label}`."""
    out = ["O"] * len(text)
    for e in entities:
        typ = mapping.get(e["label"])
        if not typ:
            continue
        s, en = e["start_offset"], e["end_offset"]
        if not (0 <= s < en <= len(text)):
            continue
        if en - s == 1:
            out[s] = f"S-{typ}"
        else:
            out[s] = f"B-{typ}"
            for k in range(s + 1, en - 1):
                out[k] = f"I-{typ}"
            out[en - 1] = f"E-{typ}"
    return out


def chunk_ranges(text: str, size: int = 200) -> list[tuple[int, int]]:
    """Absolute [start, end) ranges: split on newlines, then hard-split long lines.

    Returning offsets instead of substrings is deliberate - rebuilding a chunk by
    searching for its text silently loses spans whenever the split straddles a
    character that `find` happens to match earlier in the document.
    """
    out: list[tuple[int, int]] = []
    pos = 0
    for line in text.split("\n"):
        a, b = pos, pos + len(line)
        pos = b + 1
        i = a
        while i < b:
            j = min(i + size, b)
            out.append((i, j))
            i = j
    return out


def decode(label_ids, offsets, labels, text, base: int = 0):
    """BIOES token ids -> [(start, end, type)] in the coordinate system of `text`."""
    spans: list[list] = []
    cur = None
    last_end = -1
    for p, (s, en) in zip(label_ids, offsets):
        if s == en or s < last_end:
            continue
        last_end = en
        lab = labels[p]
        if lab == "O":
            cur = None
            continue
        pre, typ = lab.split("-", 1)
        if pre in ("B", "S") or cur is None or cur[2] != typ:
            cur = [s, en, typ]
            spans.append(cur)
        else:
            cur[1] = en
        if pre in ("E", "S"):
            cur = None
    out = []
    for s, en, typ in spans:
        a, b = s + base, en + base
        while a < b and text[a] in PUNCT:
            a += 1
        while b > a and text[b - 1] in PUNCT:
            b -= 1
        if b > a:
            out.append((a, b, typ))
    return out


def tidy(spans, text, min_len: int = 1, longest_per_start: bool = False):
    """Drop fragments and duplicate-start overlaps.

    `min_len=2` removes the single-character spans the model emits on real
    documents ("委", "博"); `longest_per_start` keeps one span per start offset,
    which stops "第七法庭" from also arriving as "七法庭".
    """
    spans = [s for s in spans if s[1] - s[0] >= min_len]
    if not longest_per_start:
        return spans
    best: dict[int, tuple[int, int, str]] = {}
    for s in spans:
        cur = best.get(s[0])
        if cur is None or s[1] > cur[1]:
            best[s[0]] = s
    return sorted(best.values())


def overlap(a, b) -> int:
    return max(0, min(a[1], b[1]) - max(a[0], b[0]))


def score(pairs) -> tuple[float, float, float]:
    """(tp, pred, gold) -> P, R, F1."""
    tp, pred, gold = pairs
    p = tp / pred if pred else 0.0
    r = tp / gold if gold else 0.0
    return p, r, (2 * p * r / (p + r) if p + r else 0.0)


# ---------------------------------------------------------------- model I/O


def load_onnx(path: Path, threads: int = 8):
    import onnxruntime as ort

    so = ort.SessionOptions()
    so.intra_op_num_threads = threads
    so.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_ALL
    return ort.InferenceSession(str(path), so, providers=["CPUExecutionProvider"])


def onnx_tag(session, tokenizer, labels, text, max_tokens: int = 250, size: int = 200):
    """Run the classifier over `text` and return spans in its coordinates."""
    import numpy as np

    inputs = {i.name for i in session.get_inputs()}
    spans = []
    for a, b in chunk_ranges(text, size):
        chunk = text[a:b]
        if not chunk.strip():
            continue
        enc = tokenizer(chunk, truncation=True, max_length=max_tokens, return_offsets_mapping=True)
        feed = {
            "input_ids": np.array([enc["input_ids"]], dtype=np.int64),
            "attention_mask": np.array([enc["attention_mask"]], dtype=np.int64),
        }
        if "token_type_ids" in inputs:
            feed["token_type_ids"] = np.zeros((1, len(enc["input_ids"])), dtype=np.int64)
        out = session.run(None, feed)[0][0]
        spans.extend(decode(out.argmax(-1).tolist(), enc["offset_mapping"], labels, text, base=a))
    return spans


# ---------------------------------------------------------------- data


def load_cluener(split: str):
    """CLUENER rows as `{text, entities}`. Downloads the parquet once."""
    import pyarrow.parquet as pq

    ensure_dirs()
    files = {
        "train": "train-00000-of-00001-39fc4e004146ece2.parquet",
        "dev": "validation-00000-of-00001-bc5663be3b7ff2cd.parquet",
    }
    path = CORPORA / f"cluener-{split}.parquet"
    if not path.exists():
        raise SystemExit(
            f"missing {path}\nrun: python fetch_corpora.py --cluener"
        )
    table = pq.read_table(path)
    return [
        {"text": table.column("text")[i].as_py(),
         "entities": table.column("entities")[i].as_py() or []}
        for i in range(table.num_rows)
    ]


def load_json(path: Path):
    return json.loads(path.read_text(encoding="utf-8"))


def write_json(path: Path, obj) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(obj, ensure_ascii=False, indent=2), encoding="utf-8")
