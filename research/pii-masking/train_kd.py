"""Distil a large teacher into a small student on the teacher's full distribution.

    python train_kd.py --teacher teacher --student hfl/chinese-electra-small-discriminator \\
        --epochs 6 --out electra-kd

Why soft labels matter here is measured, not assumed: the student trained on hard
labels reached 0.888 dev F1 and quantized to 0.858, while the distilled one reached
0.898 and quantized to 0.880. Soft labels teach how confident the teacher is near a
span boundary, and that is exactly the information 8-bit weights destroy.

Two practical notes:

* teacher and student must tokenize identically, or the logit grids do not line up.
  `hfl/*` encoders all use the same 21,128-token BERT vocabulary, which is what makes
  this cross-architecture distillation work with no alignment code.
* more epochs is not better: at 10 epochs the fp32 score rose (0.902) while the int8
  score fell (0.876). Judge every toy by the quantized number, since that is what ships.
"""
from __future__ import annotations

import argparse
import json
import random
import time

import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F
from torch.utils.data import DataLoader, Dataset
from transformers import AutoModel, AutoTokenizer

from common import (CLUENER_TYPE, CORPORA, LABELS, L2I, PIIBENCH_TYPE, RUNS,
                    char_labels, ensure_dirs, overlap)
from train_hard import DEV, Encoder, _read_cluener, decode_person, dev_person_f1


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


def build_rows(business_weight: int):
    rows = [{"text": r["text"], "entities": r["entities"]} for r in _read_cluener("train")]
    business = []
    path = CORPORA / "pii-bench-train.json"
    if business_weight and path.exists():
        for r in json.loads(path.read_text(encoding="utf-8")):
            ents = [
                {"start_offset": e["start"], "end_offset": e["end"], "label": PIIBENCH_TYPE[e["type"]]}
                for e in r.get("entities", [])
                if e.get("type") in PIIBENCH_TYPE
            ]
            if ents:
                business.append({"text": r["text"], "entities": ents})
        rows += business * business_weight
    return rows


def collate(batch, with_teacher: bool):
    width = max(len(b[0]) for b in batch)
    ids = torch.zeros(len(batch), width, dtype=torch.long)
    mask = torch.zeros(len(batch), width, dtype=torch.long)
    lab = torch.full((len(batch), width), -100, dtype=torch.long)
    for i, item in enumerate(batch):
        a, m, l = item[0], item[1], item[2]
        ids[i, : len(a)] = torch.tensor(a)
        mask[i, : len(m)] = torch.tensor(m)
        lab[i, : len(l)] = torch.tensor(l)
    if not with_teacher:
        return ids, mask, lab
    tlog = torch.zeros(len(batch), width, len(LABELS), dtype=torch.float16)
    for i, item in enumerate(batch):
        t = item[3]
        tlog[i, : t.shape[0]] = t
    return ids, mask, lab, tlog


def teacher_logits(teacher_dir: str, items, tokenizer, max_len: int, cache):
    if cache.exists():
        cached = torch.load(cache)
        print(f"teacher logits: {len(cached)} samples (cached)")
        return cached
    ck = torch.load(RUNS / teacher_dir / "model.pt", map_location="cpu")
    model = Encoder(ck["base"], len(LABELS))
    model.load_state_dict(ck["state_dict"])
    model.to(DEV).eval()
    out: list[torch.Tensor] = []
    seen = 0
    started = time.time()
    with torch.no_grad():
        for start in range(0, len(items), 64):
            batch = items[start:start + 64]
            width = max(len(b[0]) for b in batch)
            ids = torch.zeros(len(batch), width, dtype=torch.long)
            mask = torch.zeros(len(batch), width, dtype=torch.long)
            for i, (a, m, _) in enumerate(batch):
                ids[i, : len(a)] = torch.tensor(a)
                mask[i, : len(m)] = torch.tensor(m)
            logits = model(ids.to(DEV), mask.to(DEV)).float().cpu().half()
            for j in range(logits.shape[0]):
                out.append(logits[j][: len(batch[j][0])])
            seen += len(batch)
            if start % 6400 == 0:
                print(f"  teacher {seen}/{len(items)} ({time.time() - started:.0f}s)", flush=True)
    cache.parent.mkdir(parents=True, exist_ok=True)
    torch.save(out, cache)
    print(f"teacher logits cached: {len(out)} samples in {time.time() - started:.0f}s")
    return out


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--teacher", required=True, help="run name under .work/models/")
    ap.add_argument("--student", default="hfl/chinese-electra-small-discriminator")
    ap.add_argument("--temperature", type=float, default=2.0)
    ap.add_argument("--alpha", type=float, default=0.5, help="weight on the hard-label loss")
    ap.add_argument("--epochs", type=int, default=6)
    ap.add_argument("--batch-size", type=int, default=64)
    ap.add_argument("--lr", type=float, default=1e-4)
    ap.add_argument("--max-len", type=int, default=128)
    ap.add_argument("--business-weight", type=int, default=3)
    ap.add_argument("--seed", type=int, default=7)
    ap.add_argument("--out", required=True)
    args = ap.parse_args()

    torch.manual_seed(args.seed)
    np.random.seed(args.seed)
    random.seed(args.seed)
    ensure_dirs()

    tokenizer = AutoTokenizer.from_pretrained(args.student)
    rows = build_rows(args.business_weight)
    ds = Encoded(rows, tokenizer, args.max_len)
    cache = CORPORA / f"teacher-{args.teacher}.pt"
    logits = teacher_logits(args.teacher, ds.items, tokenizer, args.max_len, cache)

    combined = [(ds.items[i][0], ds.items[i][1], ds.items[i][2], logits[i]) for i in range(len(ds))]
    dl = DataLoader(combined, batch_size=args.batch_size, shuffle=True,
                    collate_fn=lambda b: collate(b, True))
    dev = _read_cluener("dev")

    model = Encoder(args.student, len(LABELS)).to(DEV)
    params = sum(p.numel() for p in model.parameters()) / 1e6
    print(f"student {args.student}: {params:.2f}M params, T={args.temperature}, "
          f"alpha={args.alpha}, {len(rows)} examples")

    opt = torch.optim.AdamW(model.parameters(), lr=args.lr, weight_decay=0.01)
    total = len(dl) * args.epochs
    sched = torch.optim.lr_scheduler.LambdaLR(
        opt, lambda s: min(1.0, (s + 1) / 50) * max(0.0, 1 - s / total))
    ce_fn = nn.CrossEntropyLoss(ignore_index=-100)

    out_dir = RUNS / args.out
    best = 0.0
    for epoch in range(args.epochs):
        model.train()
        started = time.time()
        running = 0.0
        for step, (ids, mask, lab, tlog) in enumerate(dl, 1):
            ids, mask, lab = ids.to(DEV), mask.to(DEV), lab.to(DEV)
            tlog = tlog.to(DEV).float()
            with torch.autocast("cuda", dtype=torch.float16, enabled=(DEV == "cuda")):
                logits_s = model(ids, mask)
                ce = ce_fn(logits_s.view(-1, len(LABELS)), lab.view(-1))
                keep = (lab != -100)
                kl = F.kl_div(
                    F.log_softmax(logits_s / args.temperature, dim=-1),
                    F.log_softmax(tlog / args.temperature, dim=-1),
                    log_target=True, reduction="none").sum(-1)
                kl = (kl * keep).sum() / keep.sum().clamp(min=1) * (args.temperature ** 2)
                loss = args.alpha * ce + (1 - args.alpha) * kl
            opt.zero_grad()
            loss.backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
            opt.step()
            sched.step()
            running += loss.item()
            if step % 100 == 0:
                print(f"  ep{epoch + 1} {step}/{len(dl)} loss {running / 100:.4f} "
                      f"{(time.time() - started) / 100:.2f}s/step", flush=True)
                running = 0.0
        p, r, f1 = dev_person_f1(model, dev, tokenizer, args.max_len)
        print(f"[epoch {epoch + 1}] person P={p:.3f} R={r:.3f} F1={f1:.3f}", flush=True)
        if f1 > best:
            best = f1
            out_dir.mkdir(parents=True, exist_ok=True)
            torch.save({"state_dict": model.state_dict(), "base": args.student, "labels": LABELS},
                       out_dir / "model.pt")
            tokenizer.save_pretrained(out_dir)
            (out_dir / "run_config.json").write_text(json.dumps({
                "base": args.student, "labels": LABELS, "teacher": args.teacher,
                "temperature": args.temperature, "alpha": args.alpha,
                "epochs": args.epochs, "seed": args.seed, "person_f1": f1,
            }, ensure_ascii=False, indent=2), encoding="utf-8")
            print(f"  ** saved {f1:.4f} -> {out_dir} **", flush=True)

    print(f"best person F1 {best:.4f}")


if __name__ == "__main__":
    main()
