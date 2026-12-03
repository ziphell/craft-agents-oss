"""Fine-tune a small Chinese encoder for person / address / organization spans.

    python train_hard.py --base hfl/rbt3 --epochs 6 --out rbt3
    python train_hard.py --base hfl/chinese-macbert-base --epochs 3 --out teacher

Two findings from the measurements are baked in here:

* **The corpus has to cover the deployment domain.** CLUENER is news; training on
  it alone gives 0.918 person F1 on news but drops business prose to 9/12. Mixing
  in pii-bench-zh (template business documents) restores 21/21 with no news loss.
* **A 3-layer, 768-wide encoder is the sweet spot for a *quantizable* student**,
  while a 12-layer 256-wide one (ELECTRA-small) beats it on size. Both train in
  minutes on a 4090; see RESULTS.md for the numbers.
"""
from __future__ import annotations

import argparse
import json
import os
import random
import time

import numpy as np
import torch
import torch.nn as nn
from torch.utils.data import DataLoader, Dataset
from transformers import AutoModel, AutoTokenizer

from common import (CLUENER_TYPE, CORPORA, LABELS, L2I, PIIBENCH_TYPE, RUNS,
                    char_labels, ensure_dirs, overlap, PUNCT)

DEV = "cuda" if torch.cuda.is_available() else "cpu"


class Encoder(nn.Module):
    """Encoder + a linear BIOES head. Deliberately not a `*ForTokenClassification`
    so the same class serves any HF encoder the experiments compare."""

    def __init__(self, base: str, n_classes: int):
        super().__init__()
        self.enc = AutoModel.from_pretrained(base)
        hidden = self.enc.config.hidden_size
        self.drop = nn.Dropout(0.1)
        self.head = nn.Linear(hidden, n_classes)

    def forward(self, ids, mask):
        return self.head(self.drop(self.enc(input_ids=ids, attention_mask=mask).last_hidden_state))


class Encoded(Dataset):
    def __init__(self, rows, tokenizer, max_len: int):
        self.items = []
        for r in rows:
            enc = tokenizer(r["text"], truncation=True, max_length=max_len, return_offsets_mapping=True)
            cl = char_labels(r["text"], r["entities"], CLUENER_TYPE)
            labels = [-100 if s == e else L2I[cl[s]] for s, e in enc["offset_mapping"]]
            self.items.append((enc["input_ids"], enc["attention_mask"], labels))

    def __len__(self):
        return len(self.items)

    def __getitem__(self, i):
        return self.items[i]


def collate(batch):
    width = max(len(b[0]) for b in batch)
    ids = torch.zeros(len(batch), width, dtype=torch.long)
    mask = torch.zeros(len(batch), width, dtype=torch.long)
    lab = torch.full((len(batch), width), -100, dtype=torch.long)
    for i, (a, m, l) in enumerate(batch):
        ids[i, : len(a)] = torch.tensor(a)
        mask[i, : len(m)] = torch.tensor(m)
        lab[i, : len(l)] = torch.tensor(l)
    return ids, mask, lab


def load_rows(domain: str, business_weight: int):
    train = [
        {"text": r["text"], "entities": r["entities"]}
        for r in _read_cluener("train")
    ]
    if domain == "news":
        return train
    business = []
    for r in json.loads((CORPORA / "pii-bench-train.json").read_text(encoding="utf-8")):
        ents = [
            {"start_offset": e["start"], "end_offset": e["end"], "label": PIIBENCH_TYPE[e["type"]]}
            for e in r.get("entities", [])
            if e.get("type") in PIIBENCH_TYPE
        ]
        if ents:
            business.append({"text": r["text"], "entities": ents})
    return train + business * business_weight


def _read_cluener(split: str):
    import pyarrow.parquet as pq

    path = CORPORA / f"cluener-{split}.parquet"
    if not path.exists():
        raise SystemExit(f"missing {path}; run: python fetch_corpora.py --cluener")
    t = pq.read_table(path)
    return [
        {"text": t.column("text")[i].as_py(), "entities": t.column("entities")[i].as_py() or []}
        for i in range(t.num_rows)
    ]


def decode_person(pred, offsets, text):
    spans, cur, last = [], None, -1
    for p, (s, e) in zip(pred, offsets):
        if s == e or s < last:
            continue
        last = e
        lab = LABELS[p]
        if lab == "O":
            cur = None
            continue
        pre, typ = lab.split("-", 1)
        if pre in ("B", "S") or cur is None or cur[2] != typ:
            cur = [s, e, typ]
            spans.append(cur)
        else:
            cur[1] = e
        if pre in ("E", "S"):
            cur = None
    return [(s, e) for s, e, t in spans if t == "person" and e > s]


@torch.no_grad()
def dev_person_f1(model, rows, tokenizer, max_len: int):
    model.eval()
    tp = pred = gold = 0
    for r in rows:
        text = r["text"]
        enc = tokenizer(text, truncation=True, max_length=max_len, return_offsets_mapping=True, return_tensors="pt")
        out = model(enc["input_ids"].to(DEV), enc["attention_mask"].to(DEV)).argmax(-1)[0].tolist()
        spans = decode_person(out, enc["offset_mapping"][0].tolist(), text)
        names = [(e["start_offset"], e["end_offset"]) for e in r["entities"] if e["label"] == "name"]
        used = set()
        for g in names:
            for k, p in enumerate(spans):
                if k not in used and overlap(g, p) > 0:
                    used.add(k)
                    tp += 1
                    break
        gold += len(names)
        pred += len(spans)
    p = tp / pred if pred else 0.0
    r_ = tp / gold if gold else 0.0
    return p, r_, (2 * p * r_ / (p + r_) if p + r_ else 0.0)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", default="hfl/rbt3")
    ap.add_argument("--domain", choices=("news", "mixed"), default="mixed")
    ap.add_argument("--business-weight", type=int, default=3)
    ap.add_argument("--epochs", type=int, default=6)
    ap.add_argument("--batch-size", type=int, default=64)
    ap.add_argument("--lr", type=float, default=1e-4)
    ap.add_argument("--max-len", type=int, default=128)
    ap.add_argument("--seed", type=int, default=7)
    ap.add_argument("--out", required=True, help="run name under .work/models/")
    args = ap.parse_args()

    torch.manual_seed(args.seed)
    np.random.seed(args.seed)
    random.seed(args.seed)
    ensure_dirs()

    tokenizer = AutoTokenizer.from_pretrained(args.base)
    rows = load_rows(args.domain, args.business_weight)
    ds = Encoded(rows, tokenizer, args.max_len)
    dl = DataLoader(ds, batch_size=args.batch_size, shuffle=True, collate_fn=collate)
    dev = _read_cluener("dev")

    model = Encoder(args.base, len(LABELS)).to(DEV)
    params = sum(p.numel() for p in model.parameters()) / 1e6
    print(f"{args.base}: {params:.2f}M params, {len(ds)} examples, {len(dl)} steps/epoch, device={DEV}")

    opt = torch.optim.AdamW(model.parameters(), lr=args.lr, weight_decay=0.01)
    total = len(dl) * args.epochs
    sched = torch.optim.lr_scheduler.LambdaLR(
        opt, lambda s: min(1.0, (s + 1) / 50) * max(0.0, 1 - s / total)
    )
    loss_fn = nn.CrossEntropyLoss(ignore_index=-100)

    out_dir = RUNS / args.out
    best = 0.0
    started = time.time()
    for epoch in range(args.epochs):
        model.train()
        epoch_start = time.time()
        running = 0.0
        for step, (ids, mask, lab) in enumerate(dl, 1):
            ids, mask, lab = ids.to(DEV), mask.to(DEV), lab.to(DEV)
            with torch.autocast("cuda", dtype=torch.float16, enabled=(DEV == "cuda")):
                logits = model(ids, mask)
                loss = loss_fn(logits.view(-1, len(LABELS)), lab.view(-1))
            opt.zero_grad()
            loss.backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
            opt.step()
            sched.step()
            running += loss.item()
            if step % 100 == 0:
                print(f"  ep{epoch + 1} {step}/{len(dl)} loss {running / 100:.4f} "
                      f"{(time.time() - epoch_start) / 100:.2f}s/step", flush=True)
                running = 0.0
        p, r, f1 = dev_person_f1(model, dev, tokenizer, args.max_len)
        print(f"[epoch {epoch + 1}] person P={p:.3f} R={r:.3f} F1={f1:.3f} "
              f"({(time.time() - started) / 60:.1f} min)", flush=True)
        if f1 > best:
            best = f1
            out_dir.mkdir(parents=True, exist_ok=True)
            torch.save({"state_dict": model.state_dict(), "base": args.base, "labels": LABELS},
                       out_dir / "model.pt")
            tokenizer.save_pretrained(out_dir)
            (out_dir / "run_config.json").write_text(json.dumps({
                "base": args.base, "labels": LABELS, "domain": args.domain,
                "business_weight": args.business_weight, "epochs": args.epochs,
                "lr": args.lr, "seed": args.seed, "person_f1": f1,
            }, ensure_ascii=False, indent=2), encoding="utf-8")
            print(f"  ** saved {f1:.4f} -> {out_dir} **", flush=True)

    print(f"best person F1 {best:.4f} in {(time.time() - started) / 60:.1f} min")


if __name__ == "__main__":
    main()
