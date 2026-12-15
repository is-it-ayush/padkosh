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
    parent: Entry | None = None  # "Radio" for the subentry "— Mechanic"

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
        # a headword set out left of the column on a skewed scan ("capitalistic" 39px out)
        if idx < 0 and cols and w.x0 + 2 * h >= cols[0].start and HEADWORD.match(w.text):
            idx = 0
        if idx >= 0:
            cols[idx].words.append(w)


def column_lines(col: Column, h: float) -> list[Line]:
    out = []
    for r in rows(col.words, h):
        out.append(Line(r[0].x0, min(w.y0 for w in r), max(w.y1 for w in r), r))
    return out


def indented_flags(lines: list[Line], thr: float) -> list[bool]:
    """Which lines start right of the column's left edge. The edge is the leftmost start among
    nearby lines; the window is kept short because skewed scans drift sideways down the page."""
    out = []
    for i, ln in enumerate(lines):
        base = min(x.x0 for x in lines[max(0, i - 2) : i + 3])
        out.append(ln.x0 - base > thr)
    return out


HEADWORD = re.compile(r"^[a-z][a-z-]{3,}$")
DASH = re.compile(r"^[—–\-_~]+$")


ORPHANS: list = []
GAP = 2.5  # line heights of clear space before a Hindi line that has lost its English
_LATIN_WORD = re.compile("[A-Za-z]{2,}")


def first_word(ln: Line) -> str:
    """The line's first real word, past scan specks ("_ capitalistic")."""
    for w in ln.words:
        if _LATIN_WORD.search(w.text):
            return w.text.lower()
    return ""


def parse_page(page: Page, subentries: bool = False) -> list[Entry]:
    """With subentries=True (administrative glossaries), an indented line is a subentry of the
    headword above when it has its own Hindi on the same row ("Radio" / "— Mechanic"), and a
    wrapped part of the previous entry when it does not ("Rationing" / "Officer")."""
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
        if subentries:
            en_col.words = [w for w in en_col.words if not DASH.match(w.text)]
        en_lines = column_lines(en_col, h)
        hi_lines = column_lines(hi_col, h)
        if not en_lines or not hi_lines:
            continue
        col_entries: list[Entry] = []
        head: Entry | None = None
        flags = indented_flags(en_lines, max(INDENT_PX, 0.4 * h))
        for i, ln in enumerate(en_lines):
            indented = flags[i]
            first = ln.words[0].text[:1]
            if subentries and col_entries:
                if indented or first == "(":
                    if head is not None and any(abs(hl.y0 - ln.y0) <= h * 0.6 for hl in hi_lines):
                        col_entries.append(Entry([ln], page=page.leaf, parent=head))
                    else:
                        col_entries[-1].en_lines.append(ln)
                    continue
            # In an alphabetical list a line that repeats the entry's first word is the next entry
            # ("civil liberty" / "civil list"), however indented it looks on a skewed scan.
            repeats = bool(col_entries) and first_word(ln) == first_word(col_entries[-1].en_lines[0]) != ""
            if col_entries and not repeats and ((indented and first.islower()) or first == "("):
                col_entries[-1].en_lines.append(ln)
            else:
                col_entries.append(Entry([ln], page=page.leaf))
                head = col_entries[-1]
        tol = h * 0.6
        hi_indented = indented_flags(hi_lines, max(INDENT_PX, 0.4 * h))
        for hl, ind in zip(hi_lines, hi_indented):
            owner = None
            for e in col_entries:
                if e.y0 - tol <= hl.yc:
                    owner = e
                else:
                    break
            if owner is None:
                continue
            # A Hindi line that starts at the margin below all of the entry's English, when the entry
            # already has its Hindi, begins an entry whose English the scan reading lost
            # ("capitalistic farming" → पूंजीवादी खेती). Leave it out rather than give it to the one above.
            if owner.hi_lines and not ind and hl.y0 > max(owner.en_lines[-1].y1, owner.hi_lines[-1].y1) + GAP * h:
                ORPHANS.append((page.leaf, owner, hl))
                continue
            owner.hi_lines.append(hl)
        entries.extend(col_entries)
    return entries


def line_box(ln: Line) -> tuple[int, int, int, int]:
    return (min(w.x0 for w in ln.words), min(w.y0 for w in ln.words), max(w.x1 for w in ln.words), max(w.y1 for w in ln.words))


# Devanagari letters and signs (no digits, no danda) and the punctuation the glossary prints
_CLEAN_LINE = re.compile(r"^[\u0900-\u0963\u0970-\u097f\u200c\u200d ,;.()\-]+$")


def apply_relines(entries: list[Entry], boxes: list[list]) -> int:
    """Swap in a Hindi-only re-reading of a Hindi line (see ocr/relines.py) when it is plainly
    better: no Latin or digits left, and it keeps every Devanagari word of the first reading.
    Applied after parsing, to the very line the box was cut from, so the layout cannot shift."""
    by_box = {tuple(b[:4]): b[4] for b in boxes}
    n = 0
    for e in entries:
        for ln in e.hi_lines:
            text = unicodedata.normalize("NFC", by_box.get(line_box(ln)) or "").replace("'", "").replace('"', "")
            if not _CLEAN_LINE.match(text) or text.count("(") != text.count(")"):
                continue
            new = text.split()
            if any(unicodedata.category(t[0]).startswith("M") for t in new):
                continue  # a word starting with a vowel sign: the crop cut a letter off
            old = {unicodedata.normalize("NFC", w.text).strip(",;.") for w in ln.words if DEVANAGARI.search(w.text)}
            if not new or not old <= {t.strip(",;.") for t in new}:
                continue
            w0 = ln.words[0]
            ln.words = [Word(w0.x0, w0.y0, w0.x1, w0.y1, 90, t, w0.line) for t in new if t]
            n += 1
    return n

# ---------- text cleanup ----------

_SENSE = re.compile(r"(?:^|\s)\d+\s*[.)]\s*")
_LATIN_TOKEN = re.compile(r"^[A-Za-z][A-Za-z.,'’\-]*[,;]?$")
_EN_OK = re.compile(r"^[A-Za-z][A-Za-z0-9 .,'’()\-/&+:]*$")


# Scan watermark of the Madhuban Trust copies: "Digitized by Madhuban Trust, Delhi", "CC-0. ...".
_WATERMARK = re.compile(r"\b(?:Digitized|Madhuban|Trust,?|CC-0\.?)(?:\s+(?:Digitized|by|Madhuban|Trust,?|Delhi))*")


def clean_en(lines: list[Line]) -> str:
    text = _WATERMARK.sub(" ", " ".join(ln.text for ln in lines))
    text = re.sub(r"\(\s*=[^)]*\)?", "", text)  # drop "(= synonym)" cross-references
    text = re.sub(r"-\s+(?=[a-z])", "", text)  # de-hyphenate line wraps: "hydrometeorologic- al"
    # A speck read as a quote mark: "Canis lupus’", "disintegrating’ agent", "choking coil Phy’".
    # Only "’s" and a plural "s’ " mean something in a headword.
    if "‘" not in text:
        text = re.sub(r"(?<![sS])’(?=\s|$)|’$", "", text)
    text = re.sub(r"\s+", " ", text).strip(" ,;:.-")
    return unicodedata.normalize("NFC", text)


_MIXED_JUNK = re.compile(r"CC-0|[A-Za-z][\u0900-\u097f]|[\u0900-\u097f][A-Za-z]|[A-Za-z]\|")
_LONE_LETTER = re.compile(r"^[\u0915-\u0939\u0958-\u095f][|.]?$")


_GRAMMAR = re.compile(r"^\((?:vb|adj|adv|n|v|vi|vt|a)\.?\)$")
_LATIN = re.compile(r"[A-Za-z\u00c0-\u024f]")


def _drop_latin_specks(toks: list[str]) -> list[str]:
    """Tokens with Latin letters and no Devanagari that _LATIN_TOKEN misses because of a digit or
    sign ("G!", "Ph)", "C1", "were:"). The printed grammar labels "(vb.)", "(n.)" stay, and a
    dropped token's bracket stays: "(afer मे)" → "(मे)", "मानक ae)" → "मानक)"."""
    out: list[str] = []
    depth = 0
    for t in toks:
        if _LATIN.search(t) and not re.search(r"[\u0900-\u097f]", t) and not _GRAMMAR.match(t):
            sep = t[-1] if t[-1] in ",;" else ""
            core = t.rstrip(",;")
            if core.startswith("(") and ")" not in core:
                out.append("(")
                depth += 1
            elif core.endswith(")") and "(" not in core and depth > 0:
                out.append(")")
                depth -= 1
            if sep and out:
                out[-1] += sep  # the comma that splits two equivalents
            continue
        depth = max(0, depth + t.count("(") - t.count(")"))
        out.append(t)
    text = " ".join(out).replace("( ", "(").replace(" )", ")").replace(" ,", ",")
    return re.sub(r"\(\)|\($", "", text).split()


def split_hi(lines: list[Line], specks: bool = False, slash: bool = False) -> list[str]:
    """Split the Hindi column into equivalents. specks: drop lone letters at the ends. slash: "/" and
    "|" (how OCR reads a slash) also separate equivalents, as in the administrative glossaries."""
    raw = " ".join(ln.text for ln in lines)
    raw = unicodedata.normalize("NFC", raw)
    # drop OCR junk: Latin-only tokens inside the Hindi column
    toks = [t for t in raw.split() if not _LATIN_TOKEN.match(t) and not _MIXED_JUNK.search(t)]
    raw = " ".join(_drop_latin_specks(toks))
    parts: list[str] = []
    for sense in _SENSE.split(raw):
        depth, cur = 0, ""
        for ch in sense:
            if ch == "(":
                depth += 1
            elif ch == ")":
                depth = max(0, depth - 1)
            if (ch in ",;" or (slash and ch in "/|")) and depth == 0:
                parts.append(cur)
                cur = ""
            else:
                cur += ch
        parts.append(cur)
    out = []
    for p in parts:
        p = re.sub(r"\s+", " ", p).strip(" .,;:-|")
        if "[" not in p:
            p = p.rstrip("] ")  # a stray bracket from a speck: "अवकाश]"
        # a lone letter at either end is a speck or a cut-off neighbour: "ट विद्युत-परिपथ". Opt-in,
        # since in linguistics a lone letter is often the term itself ("पश्च ल", dark l).
        words = p.split()
        while specks and len(words) > 1 and _LONE_LETTER.match(words[0]):
            words.pop(0)
        while specks and len(words) > 1 and _LONE_LETTER.match(words[-1]):
            words.pop()
        p = " ".join(words)
        if p and DEVANAGARI.search(p) and p not in out:
            out.append(p)
    return out


def page_number_map(base: str) -> dict[int, str]:
    p = RAW / f"{base}_page_numbers.json"
    if not p.exists():
        return {}
    data = json.loads(p.read_text())
    return {pg["leafNum"]: pg.get("pageNumber") or "" for pg in data.get("pages", [])}


def code_table(subjects: dict, fragments: list[str]) -> dict[str, str]:
    """Subject code and its OCR misreadings → domain slug. Two-word codes ("Pol. Sc.") are keyed
    with a space ("Pol Sc"); fragments map to "" and are dropped without giving a subject."""
    out = {f: "" for f in fragments}
    for code, s in subjects.items():
        for c in [code, *s.get("ocr", [])]:
            out[c] = s["slug"]
    return out


_ABBR = re.compile(r"^\(?(?:[A-Z01]\.){2,}[A-Z01]?\)?$")
_PUNCT = ",.;:()"


def fix_digits(en: str) -> str:
    """The sciences and humanities scans read o as 0 ("g0ssypinus", "C0m") and garble subject codes
    into letters and digits ("4nthr0p", "P19", "B0/"). Read the 0 back as o; a token that still
    mixes letters with digits or "/" is a garbled code and is dropped. Hyphenated tokens
    ("carbon-14", "1-ol") are left alone, and "S.0.S." reads as S.O.S."""
    out = []
    for tok in en.split():
        core = tok.strip(_PUNCT)
        if not re.search(r"\d", core) or not re.search(r"[A-Za-z]", core):
            out.append(tok)
        elif "-" in core:
            out.append(re.sub(r"(?<=[A-Za-z])0(?=[A-Za-z])|(?<=-)0(?=[a-z])", "o", tok))
        elif core == "1/O":
            out.append(tok.replace("1/O", "I/O"))
        elif _ABBR.match(core):
            out.append(tok.replace("0", "O").replace("1", "I"))
        else:
            fixed = re.sub(r"(?<=[A-Za-z])0|0(?=[A-Za-z])", "o", tok)
            if not re.search(r"[\d/]", fixed):
                out.append(fixed)
    return " ".join(out)


def fix_tail(en: str, subjects: dict, words: dict[str, str]) -> tuple[str, list[str]]:
    """The last word of a headword, after a lowercase word, is often a subject code the scan misread
    into a short word ("absolute coulomb Pig" → Phy) or a word whose first letter it misread
    ("contact Jens" → lens). Only the last word is looked at, so "Pig" or "How" elsewhere stays."""
    tail = {v: s["slug"] for s in subjects.values() for v in s.get("ocr_tail", [])}
    found: list[str] = []
    toks = en.split()
    while len(toks) >= 2 and toks[-2][:1].islower():
        last = toks[-1].rstrip(",;:.")
        if last in tail:
            found.append(tail[last])
            toks.pop()
        elif last in words:
            toks[-1] = words[last]
            break
        else:
            break
    return " ".join(toks), found


def strip_codes(en: str, codes: dict[str, str]) -> tuple[str, list[str]]:
    """Take subject codes out of a headword: "horizontal control Gl, Gg survey" →
    ("horizontal control survey", ["geology", "geography"]). OCR often puts the code mid-line."""
    found: list[str] = []
    kept = []
    toks = en.split()
    key = lambda t: t.strip(",;:").rstrip(".")
    i = 0
    while i < len(toks):
        pair = f"{key(toks[i])} {key(toks[i + 1])}" if i + 1 < len(toks) else ""
        if pair in codes:
            slug, i = codes[pair], i + 2
        elif key(toks[i]) in codes:
            slug, i = codes[key(toks[i])], i + 1
        else:
            kept.append(toks[i])
            i += 1
            continue
        if slug and slug not in found:
            found.append(slug)
    # a quote speck left at the end once the code is gone: "Canis lupus’ Zl"
    return re.sub(r"\s+", " ", " ".join(kept)).strip(" ,;:.-’"), found


# Short tokens a real headword can contain; anything else this short is OCR debris ("ae", "iz").
_SHORT_OK = set("a of in on to by at as or an no up is it be per via vs pH".split()) | set(
    "He Li Be Ne Na Mg Al Si Cl Ar Ca Sc Ti Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr Rb Sr Zr Nb Mo Tc Ru Rh Pd Ag Cd "
    "In Sn Sb Te Xe Cs Ba La Ce Pr Nd Pm Sm Eu Gd Tb Dy Ho Er Tm Yb Lu Hf Ta Re Os Ir Pt Au Hg Tl Pb Bi Po At Rn Fr "
    "Ra Ac Th Pa Np Pu Am Cm Bk Cf Es Fm Md No Lr DNA RNA ATP".split()
)


_STOP = set("a an the of in on to by at as or and for with from per via into under over without".split())


def looks_garbled(en: str) -> bool:
    """For the noisy scans: 5+ content words is nearly always neighbours run together, and a short
    token that is not a word or symbol is a speck read as letters."""
    toks = [t.strip(".,;:()'’") for t in en.split()]
    if sum(t.lower() not in _STOP for t in toks) >= 5:
        return True
    if any(a.lower() == b.lower() for a, b in zip(toks, toks[1:])):
        return True  # "edge edge", "vein vein": a word read twice
    for t in toks:
        if len(t) == 1 and t.islower() and t != "a":
            return True
        if len(t) == 2 and t not in _SHORT_OK and t.lower() not in _SHORT_OK:
            return True
    return False


def parse_glossary(g: dict, sources: dict) -> tuple[list[dict], list[dict], Counter]:
    pages = read_hocr(RAW / f"{g['base']}_hocr.html")
    # our own OCR keeps the archive scan's leaf numbers, so it can use that scan's page map
    pnums = page_number_map(g.get("pages_base", g["base"]))
    group = g.get("subject_codes")
    codes = code_table(sources["subjects"][group], sources.get("subject_fragments", {}).get(group, [])) if group else {}
    stats: Counter = Counter()
    good, review = [], []
    relines_file = RAW / g["id"] / "relines.json"
    relines = json.loads(relines_file.read_text(encoding="utf-8")) if relines_file.exists() else {}
    for page in pages:
        # the preface and the expert committee lists come before the glossary proper; their
        # example words and names ("CHANDRA" → इलाहाबाद विश्वविद्यालय) are not entries
        if page.leaf < g.get("first_leaf", 0):
            continue
        entries = parse_page(page, subentries=g.get("subentries", False))
        if str(page.leaf) in relines:
            stats["relined"] += apply_relines(entries, relines[str(page.leaf)])
        for e in entries:
            stats["entries"] += 1
            en = clean_en(e.en_lines)
            if e.parent is not None:
                en = f"{clean_en(e.parent.en_lines)} {en}"
            hi = split_hi(e.hi_lines, specks=g.get("strip_specks", False), slash=g.get("slash_separates", False))
            found: list[str] = []
            if codes:
                en, found = strip_codes(en, codes)
                # then the codes that read right only once 0 is o ("C0m"), and drop the rest
                en, more = strip_codes(fix_digits(en), codes)
                found += [f for f in more if f not in found]
                en, more = fix_tail(en, sources["subjects"][group], sources.get("tail_words", {}).get(group, {}))
                found += [f for f in more if f not in found]
            rec = {
                "en": en,
                "hi": hi,
                "glossary": g["id"],
                "domain": found[0] if found else g["domain"],
                "leaf": page.leaf,
                "page": pnums.get(page.leaf, ""),
            }
            if not hi:
                stats["no_hindi"] += 1
                review.append(rec | {"reason": "no_hindi"})
                continue
            # Every headword in these glossaries is capitalised; a lowercase start is a cut-off fragment.
            if g.get("capitalised") and not en[:1].isupper():
                stats["fragment"] += 1
                review.append(rec | {"reason": "fragment"})
                continue
            if all(t.lower().strip(".,") in _STOP | {"it"} for t in en.split()):
                stats["bad_en"] += 1  # "in", "of the", "it" (Lit. Crit. cut short): a scrap, never a headword
                review.append(rec | {"reason": "bad_en"})
                continue
            if g.get("strict") and looks_garbled(en):
                stats["garbled"] += 1
                review.append(rec | {"reason": "garbled"})
                continue
            if not _EN_OK.match(en) or len(en) > 80:
                stats["bad_en"] += 1
                review.append(rec | {"reason": "bad_en"})
                continue
            good.append(rec)
            # A term marked for several subjects is listed under each of them.
            good.extend(rec | {"domain": d} for d in found[1:])
    stats["kept"] = len(good)
    return good, review, stats


def main(argv: list[str]) -> None:
    sources = json.loads((ROOT / "sources.json").read_text())
    only = set(argv)
    OUT.mkdir(exist_ok=True)
    for g in sources["glossaries"]:
        if only and g["id"] not in only:
            continue
        good, review, stats = parse_glossary(g, sources)
        (OUT / f"{g['id']}.parsed.jsonl").write_text("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in good))
        (OUT / f"{g['id']}.review.jsonl").write_text("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in review))
        print(f"{g['id']:>9}: {dict(stats)}")


if __name__ == "__main__":
    main(sys.argv[1:])
