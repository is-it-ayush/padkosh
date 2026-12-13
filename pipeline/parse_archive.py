"""Rebuild English → Hindi glossary entries from hOCR word boxes.

Glossary pages are laid out as one or two "pair columns", each made of an
English sub-column and a Hindi sub-column. Plain OCR text serialises those
columns separately, so we work from word coordinates instead:

1. Detect column starts per page from the x-position of segment-leading words.
2. Assign every word to a column, then group each column into visual lines.
3. An English line that is not indented starts a new entry; indented lines
   continue the previous headword.
4. Hindi lines are attached to the entry whose vertical span contains them.
"""
from __future__ import annotations

import json
import re
import statistics
import sys
import unicodedata
from collections import Counter
from dataclasses import dataclass, field
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from hocr import Page, Word, read_hocr  # noqa: E402

ROOT = Path(__file__).resolve().parent
RAW = ROOT / "raw"
OUT = ROOT / "out"

DEVANAGARI = re.compile(r"[ऀ-ॿ]")
LATIN = re.compile(r"[A-Za-z]")
NUMERIC = re.compile(r"^[\d\W_]+$")

BIN = 12          # px histogram bin for column starts
INDENT_PX = 7     # how far right a line must start to count as a continuation
GAP_FACTOR = 3.0  # gap (in median word heights) that separates two segments


def script(text: str) -> str:
    d = len(DEVANAGARI.findall(text))
    lat = len(LATIN.findall(text))
    if d == 0 and lat == 0:
        return "x"
    return "hi" if d >= lat else "en"


@dataclass
class Column:
    start: float
    lang: str
    words: list[Word] = field(default_factory=list)


@dataclass
class Line:
    x0: int
    y0: int
    y1: int
    words: list[Word]

    @property
    def yc(self) -> float:
        return (self.y0 + self.y1) / 2

    @property
    def text(self) -> str:
        return " ".join(w.text for w in self.words)


@dataclass
class Entry:
    en_lines: list[Line]
    hi_lines: list[Line] = field(default_factory=list)
    page: int = 0

    @property
    def y0(self) -> int:
        return self.en_lines[0].y0


def rows(words: list[Word], h: float) -> list[list[Word]]:
    """Group words into visual rows by vertical centre."""
    out: list[list[Word]] = []
    for w in sorted(words, key=lambda w: w.yc):
        if out and abs(w.yc - statistics.fmean(x.yc for x in out[-1])) < h * 0.55:
            out[-1].append(w)
        else:
            out.append([w])
    return [sorted(r, key=lambda w: w.x0) for r in out]


def detect_columns(page: Page, h: float) -> list[Column]:
    """Find left edges of text columns and label them en/hi by majority script."""
    leaders: list[Word] = []
    for row in rows([w for w in page.words if not NUMERIC.match(w.text)], h):
        prev: Word | None = None
        for w in row:
            s = script(w.text)
            if prev is None or (w.x0 - prev.x1) > h * GAP_FACTOR or (
                s != "x" and script(prev.text) not in (s, "x")
            ):
                leaders.append(w)
            prev = w
    if not leaders:
        return []
    hist = Counter(w.x0 // BIN for w in leaders)
    floor = max(4, 0.12 * max(hist.values()))
    peaks = sorted(b for b, c in hist.items() if c >= floor)
    # merge adjacent bins into one column start (weighted by count)
    groups: list[list[int]] = []
    for b in peaks:
        if groups and b - groups[-1][-1] <= 3:
            groups[-1].append(b)
        else:
            groups.append([b])
    cols: list[Column] = []
    for g in groups:
        members = [w for w in leaders if w.x0 // BIN in range(g[0] - 1, g[-1] + 2)]
        votes = Counter(script(w.text) for w in members if script(w.text) != "x")
        if not votes:
            continue
        start = min(w.x0 for w in members if w.x0 // BIN >= g[0])
        cols.append(Column(start=start, lang=votes.most_common(1)[0][0]))
    # collapse consecutive columns with the same language (ragged wrap points)
    merged: list[Column] = []
    for c in cols:
        if merged and merged[-1].lang == c.lang:
            continue
        merged.append(c)
    return merged


def assign(page: Page, cols: list[Column], h: float) -> None:
    for w in page.words:
        if NUMERIC.match(w.text):
            continue
        idx = -1
        for i, c in enumerate(cols):
            if w.x0 + h >= c.start:
                idx = i
        if idx >= 0:
            cols[idx].words.append(w)


def column_lines(col: Column, h: float) -> list[Line]:
    out = []
    for r in rows(col.words, h):
        out.append(Line(r[0].x0, min(w.y0 for w in r), max(w.y1 for w in r), r))
    return out


def parse_page(page: Page) -> list[Entry]:
    if len(page.words) < 20:
        return []
    h = statistics.median(w.y1 - w.y0 for w in page.words)
    cols = detect_columns(page, h)
    # need at least one en column directly followed by a hi column
    # Pages must read en|hi(|en|hi). Pages starting with a Hindi column are the
    # Hindi→English reverse index (same data, reversed) and are skipped.
    if len(cols) < 2 or cols[0].lang != "en":
        return []
    pairs = [(cols[i], cols[i + 1]) for i in range(0, len(cols) - 1, 2) if cols[i].lang == "en" and cols[i + 1].lang == "hi"]
    if not pairs:
        return []
    assign(page, cols, h)
    entries: list[Entry] = []
    for en_col, hi_col in pairs:
        en_lines = column_lines(en_col, h)
        hi_lines = column_lines(hi_col, h)
        if not en_lines or not hi_lines:
            continue
        col_entries: list[Entry] = []
        for i, ln in enumerate(en_lines):
            window = en_lines[max(0, i - 4) : i + 5]
            base = min(x.x0 for x in window)
            indented = ln.x0 - base > INDENT_PX
            first = ln.words[0].text[:1]
            if col_entries and ((indented and first.islower()) or first == "("):
                col_entries[-1].en_lines.append(ln)
            else:
                col_entries.append(Entry([ln], page=page.leaf))
        tol = h * 0.6
        for hl in hi_lines:
            owner = None
            for e in col_entries:
                if e.y0 - tol <= hl.yc:
                    owner = e
                else:
                    break
            if owner is not None:
                owner.hi_lines.append(hl)
        entries.extend(col_entries)
    return entries


# ---------- text cleanup ----------

_SENSE = re.compile(r"(?:^|\s)\d+\s*[.)]\s*")
_LATIN_TOKEN = re.compile(r"^[A-Za-z][A-Za-z.,'’\-]*[,;]?$")
_EN_OK = re.compile(r"^[A-Za-z][A-Za-z0-9 .,'’()\-/&+:]*$")


def clean_en(lines: list[Line]) -> str:
    text = " ".join(ln.text for ln in lines)
    text = re.sub(r"\(\s*=[^)]*\)?", "", text)  # drop "(= synonym)" cross-references
    text = re.sub(r"-\s+(?=[a-z])", "", text)  # de-hyphenate line wraps: "hydrometeorologic- al"
    text = re.sub(r"\s+", " ", text).strip(" ,;:.-")
    return unicodedata.normalize("NFC", text)


def split_hi(lines: list[Line]) -> list[str]:
    raw = " ".join(ln.text for ln in lines)
    raw = unicodedata.normalize("NFC", raw)
    # drop OCR junk: Latin-only tokens inside the Hindi column
    toks = [t for t in raw.split() if not _LATIN_TOKEN.match(t)]
    raw = " ".join(toks)
    parts: list[str] = []
    for sense in _SENSE.split(raw):
        depth, cur = 0, ""
        for ch in sense:
            if ch == "(":
                depth += 1
            elif ch == ")":
                depth = max(0, depth - 1)
            if ch in ",;" and depth == 0:
                parts.append(cur)
                cur = ""
            else:
                cur += ch
        parts.append(cur)
    out = []
    for p in parts:
        p = re.sub(r"\s+", " ", p).strip(" .,;:-|")
        if p and DEVANAGARI.search(p) and p not in out:
            out.append(p)
    return out


def page_number_map(base: str) -> dict[int, str]:
    p = RAW / f"{base}_page_numbers.json"
    if not p.exists():
        return {}
    data = json.loads(p.read_text())
    return {pg["leafNum"]: pg.get("pageNumber") or "" for pg in data.get("pages", [])}


def parse_glossary(g: dict) -> tuple[list[dict], list[dict], Counter]:
    pages = read_hocr(RAW / f"{g['base']}_hocr.html")
    pnums = page_number_map(g["base"])
    stats: Counter = Counter()
    good, review = [], []
    for page in pages:
        for e in parse_page(page):
            stats["entries"] += 1
            en = clean_en(e.en_lines)
            hi = split_hi(e.hi_lines)
            rec = {
                "en": en,
                "hi": hi,
                "glossary": g["id"],
                "domain": g["domain"],
                "leaf": page.leaf,
                "page": pnums.get(page.leaf, ""),
            }
            if not hi:
                stats["no_hindi"] += 1
                review.append(rec | {"reason": "no_hindi"})
                continue
            if not _EN_OK.match(en) or len(en) > 80:
                stats["bad_en"] += 1
                review.append(rec | {"reason": "bad_en"})
                continue
            good.append(rec)
    stats["kept"] = len(good)
    return good, review, stats


def main(argv: list[str]) -> None:
    sources = json.loads((ROOT / "sources.json").read_text())
    only = set(argv)
    OUT.mkdir(exist_ok=True)
    for g in sources["glossaries"]:
        if only and g["id"] not in only:
            continue
        good, review, stats = parse_glossary(g)
        (OUT / f"{g['id']}.parsed.jsonl").write_text("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in good))
        (OUT / f"{g['id']}.review.jsonl").write_text("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in review))
        print(f"{g['id']:>9}: {dict(stats)}")


if __name__ == "__main__":
    main(sys.argv[1:])
