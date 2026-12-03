"""Export a trained run to ONNX and quantize it to int8.

    python export_onnx.py --run electra-kd

**Only `quantize_dynamic(weight_type=QInt8, per_channel=False)` is safe here.**
Measured on the 12-layer teacher (person F1 on CLUENER dev):

    fp32                 0.917
    dynamic, pc=False    0.688   <- recall halves
    dynamic, pc=True     0.000   <- all-O
    static QDQ U8        0.000
    static QDQ S8+rr     0.008
    quantize_static on the fused graph -> raises inside onnxruntime's matmul.py

The static paths fail because onnxruntime mishandles this exported graph: it warns
`Axis 1 is out-of-range for ... LayerNorm.weight` and produces NaN scales. The same
graph exported through `optimum` avoids that but needs transformers 4.x, which the
training venv does not use. So: export with torch, quantize dynamically, and verify
the quantized model against the dev set before shipping it (see evaluate.py).

A *small* student is what makes this work at all: the 12.3M ELECTRA-small quantizes
from 0.895 to 0.880, while the 102M teacher loses 0.23.
"""
from __future__ import annotations

import argparse
import json
import os

import torch
import torch.nn as nn
from transformers import AutoModel, AutoTokenizer

from common import LABELS, ONNX, RUNS, ensure_dirs
from train_hard import Encoder


def export(run: str, out_dir, opset: int = 17):
    ck = torch.load(RUNS / run / "model.pt", map_location="cpu")
    model = Encoder(ck["base"], len(LABELS))
    model.load_state_dict(ck["state_dict"])
    model.eval()
    fp32 = out_dir / "model.onnx"
    if not fp32.exists():
        ids = torch.ones(1, 8, dtype=torch.long)
        mask = torch.ones(1, 8, dtype=torch.long)
        torch.onnx.export(
            model, (ids, mask), str(fp32),
            input_names=["input_ids", "attention_mask"], output_names=["logits"],
            dynamic_axes={"input_ids": {0: "b", 1: "s"},
                          "attention_mask": {0: "b", 1: "s"},
                          "logits": {0: "b", 1: "s"}},
            opset_version=opset, dynamo=False)
    print(f"fp32 {fp32.stat().st_size / 1e6:.0f} MB")
    return fp32


def quantize(fp32, out_dir):
    from onnxruntime.quantization import QuantType, quantize_dynamic

    int8 = out_dir / "model_int8.onnx"
    if not int8.exists():
        quantize_dynamic(str(fp32), str(int8), weight_type=QuantType.QInt8, per_channel=False)
    print(f"int8 {int8.stat().st_size / 1e6:.0f} MB")
    return int8


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--run", required=True, help="run name under .work/models/")
    ap.add_argument("--no-int8", action="store_true")
    args = ap.parse_args()

    ensure_dirs()
    run_dir = RUNS / args.run
    if not (run_dir / "model.pt").exists():
        raise SystemExit(f"no checkpoint at {run_dir / 'model.pt'}")

    out_dir = ONNX / args.run
    out_dir.mkdir(parents=True, exist_ok=True)
    tokenizer = AutoTokenizer.from_pretrained(run_dir)
    tokenizer.save_pretrained(out_dir)

    fp32 = export(args.run, out_dir)
    int8 = None if args.no_int8 else quantize(fp32, out_dir)

    (out_dir / "export.json").write_text(json.dumps({
        "run": args.run,
        "fp32_mb": round(fp32.stat().st_size / 1e6, 1),
        "int8_mb": round(int8.stat().st_size / 1e6, 1) if int8 else None,
        "recipe": "quantize_dynamic(weight_type=QInt8, per_channel=False)",
    }, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"-> {out_dir}")


if __name__ == "__main__":
    main()
