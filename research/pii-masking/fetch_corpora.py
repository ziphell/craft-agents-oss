"""Download the two public corpora this project trains and evaluates on.

    python fetch_corpora.py --cluener      # 10,748 train / 1,343 dev sentences
    python fetch_corpora.py --pii-bench    # 800 eval docs + ~5k train docs

CLUENER2020 (via `xusenlin/clue-ner`) is real news text with person / company /
organization / government / address labels - the honest benchmark, because the
model has never seen it.

pii-bench-zh (`wan9yu/pii-bench-zh`) is template-generated Chinese documents.
It is easy by construction, so its scores measure the regex layer more than the
model; it is here to train the business-document domain and to catch regressions.

The dataset server rate-limits, hence the retries. Row ranges are fixed so that
the evaluation slice (0-800) never overlaps the training slice (800+).
"""
from __future__ import annotations

import argparse
import json
import time
import urllib.request
from pathlib import Path

from common import CORPORA, ensure_dirs

CLUENER_FILES = {
    "train": "train-00000-of-00001-39fc4e004146ece2.parquet",
    "dev": "validation-00000-of-00001-bc5663be3b7ff2cd.parquet",
}
CLUENER_BASE = "https://huggingface.co/datasets/xusenlin/clue-ner/resolve/main/data"
PIIBENCH_ROWS = "https://datasets-server.huggingface.co/rows"


def download(url: str, dest: Path) -> None:
    if dest.exists():
        print(f"  have {dest.name} ({dest.stat().st_size / 1e6:.1f} MB)")
        return
    dest.parent.mkdir(parents=True, exist_ok=True)
    print(f"  get {url}")
    with urllib.request.urlopen(url, timeout=120) as r, open(dest, "wb") as f:
        f.write(r.read())
    print(f"  -> {dest.name} ({dest.stat().st_size / 1e6:.1f} MB)")


def cluener() -> None:
    for split, name in CLUENER_FILES.items():
        download(f"{CLUENER_BASE}/{name}", CORPORA / f"cluener-{split}.parquet")


def pii_bench_page(offset: int, length: int = 100) -> list[dict]:
    url = (
        f"{PIIBENCH_ROWS}?dataset=wan9yu%2Fpii-bench-zh&config=default"
        f"&split=train&offset={offset}&length={length}"
    )
    for attempt in range(6):
        try:
            with urllib.request.urlopen(url, timeout=60) as r:
                payload = json.loads(r.read())
            return [row["row"] for row in payload.get("rows", [])]
        except Exception as exc:  # rate limit, transient HTML, ...
            wait = 1.5 * (attempt + 1)
            print(f"    retry {offset} in {wait:.0f}s ({exc})")
            time.sleep(wait)
    raise SystemExit(f"giving up on offset {offset}")


def pii_bench() -> None:
    for name, start, stop in (("eval", 0, 800), ("train", 800, 9000)):
        dest = CORPORA / f"pii-bench-{name}.json"
        if dest.exists():
            print(f"  have {dest.name}")
            continue
        rows: list[dict] = []
        for offset in range(start, stop, 100):
            page = pii_bench_page(offset)
            if not page:
                break
            rows.extend(page)
            if len(page) < 100:
                break
            if offset % 2000 == 0:
                print(f"    {offset - start:>5} rows")
            time.sleep(0.12)
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_text(json.dumps(rows, ensure_ascii=False), encoding="utf-8")
        print(f"  -> {dest.name}: {len(rows)} rows")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--cluener", action="store_true")
    ap.add_argument("--pii-bench", action="store_true")
    args = ap.parse_args()
    ensure_dirs()
    if not args.cluener and not args.pii_bench:
        args.cluener = args.pii_bench = True
    if args.cluener:
        print("CLUENER")
        cluener()
    if args.pii_bench:
        print("pii-bench-zh")
        pii_bench()


if __name__ == "__main__":
    main()
