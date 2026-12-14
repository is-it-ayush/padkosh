"""Re-read Hindi lines that came out partly Latin. Tesseract with eng+hin reads some Devanagari words
as Latin ("Fa तापन" for "रूक्ष तापन"); the parser drops the Latin and keeps a cut-off term. Each such
line is cropped from the page scan and read again with Hindi only, one line at a time.

    python3 -I ocr/relines.py sci-2   # writes raw/sci-2/relines.json (needs Docker, like run.sh)

parse_archive.py applies relines.json when present (see apply_relines).
"""
from __future__ import annotations

import json
import statistics
import subprocess
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

import parse_archive as P  # noqa: E402
from hocr import read_hocr  # noqa: E402

PAD = 8


def todo(id_: str) -> dict[int, list[list[int]]]:
    g = next(g for g in json.loads((ROOT / "sources.json").read_text())["glossaries"] if g["id"] == id_)
    out: dict[int, list[list[int]]] = {}
    for page in read_hocr(P.RAW / f"{g['base']}_hocr.html"):
        for e in P.parse_page(page, subentries=g.get("subentries", False)):
            for ln in e.hi_lines:
                if any(P._LATIN_TOKEN.match(w.text) for w in ln.words):
                    box = list(P.line_box(ln))
                    out.setdefault(page.leaf, []).append(box)
    return out


def main(id_: str) -> None:
    base = P.RAW / id_
    crops = base / "relines"
    crops.mkdir(exist_ok=True)
    boxes = todo(id_)
    names: dict[str, tuple[int, list[int]]] = {}
    for leaf, bs in boxes.items():
        im = None
        for b in bs:
            name = f"{leaf:04d}_{b[0]}_{b[1]}"
            names[name] = (leaf, b)
            if (crops / f"{name}.png").exists():
                continue
            im = im or Image.open(base / "jp2" / f"p{leaf:04d}.jp2").convert("L")
            im.crop((max(0, b[0] - PAD), max(0, b[1] - PAD), b[2] + PAD, b[3] + PAD)).save(crops / f"{name}.png")
    print(f"{len(names)} lines on {len(boxes)} pages")
    subprocess.run(["docker", "build", "-q", "-t", "padkosh-ocr", str(ROOT / "ocr")], check=True, stdout=subprocess.DEVNULL)
    subprocess.run(
        ["docker", "run", "--rm", "-v", f"{crops}:/w", "-w", "/w", "padkosh-ocr", "sh", "-c",
         'ls *.png | OMP_THREAD_LIMIT=1 parallel -j"$(nproc)" "[ -s {.}.txt ] || tesseract {} {.} -l hin --psm 7 >/dev/null 2>&1"'],
        check=True,
    )
    out: dict[str, list] = {}
    for name, (leaf, b) in sorted(names.items()):
        f = crops / f"{name}.txt"
        if f.exists():
            out.setdefault(str(leaf), []).append([*b, f.read_text(encoding="utf-8").strip()])
    (base / "relines.json").write_text(json.dumps(out, ensure_ascii=False, indent=0), encoding="utf-8")
    print(f"wrote {base / 'relines.json'}")


if __name__ == "__main__":
    main(sys.argv[1])
