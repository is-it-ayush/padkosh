"""Merge Tesseract's one-file-per-page hOCR (raw/<id>/hocr/pNNNN.hocr) into the single
<base>_hocr.html that parse_archive.py reads. Tesseract numbers every page "page_1" and
quotes some attributes with ', so pages get their leaf number (from the file name) and "."""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "raw"
_TAG = re.compile(r"<[^>]+>")
_ATTR = re.compile(r"(\w+)='([^']*)'")


def merge(id_: str) -> Path:
    g = next(g for g in json.loads((ROOT / "sources.json").read_text())["glossaries"] if g["id"] == id_)
    out = RAW / f"{g['base']}_hocr.html"
    parts = ["<html><body>\n"]
    for f in sorted((RAW / id_ / "hocr").glob("p*.hocr")):
        leaf = int(f.stem[1:])
        src = f.read_text(encoding="utf-8")
        body = src[src.index("<body>") + 6 : src.rindex("</body>")]
        body = _TAG.sub(lambda m: _ATTR.sub(lambda a: f'{a[1]}="{a[2].replace(chr(34), "")}"', m.group(0)), body)
        body = body.replace('id="page_1"', f'id="page_{leaf}"', 1)
        parts.append(body)
    parts.append("</body></html>\n")
    out.write_text("".join(parts), encoding="utf-8")
    return out


if __name__ == "__main__":
    print(f"wrote {merge(sys.argv[1])}")
