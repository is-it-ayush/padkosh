"""Find likely OCR typos in English headwords and suggest fixes.

A word is suspect when it is not in the system word list and appears in only one or two headwords.
A suggestion is a "known" word (in the word list, or common across the glossaries) one OCR slip
away: a single edit, or a common confusion such as rn/m, cl/d, li/h.

Writes out/spell.review.tsv (English) and out/spell_hi.review.tsv (Hindi)
for hand review. Accepted fixes go in corrections.json under
"en_words" and "hi_words", which build_sql.py applies word by word.

Usage: python spellcheck.py [/usr/share/dict/words]
"""
from __future__ import annotations

import json
import re
import sys
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent
OUT = ROOT / "out"
WORD = re.compile(r"[a-z]+")
LETTERS = "abcdefghijklmnopqrstuvwxyz"
# Multi-letter shapes OCR swaps for each other (both directions are tried).
CONFUSIONS = [("rn", "m"), ("cl", "d"), ("li", "h"), ("ii", "u"), ("vv", "w"), ("in", "m"), ("ri", "n"), ("tl", "d")]


def edits1(w: str) -> set[str]:
    splits = [(w[:i], w[i:]) for i in range(len(w) + 1)]
    out = {a + b[1:] for a, b in splits if b}
    out |= {a + b[1] + b[0] + b[2:] for a, b in splits if len(b) > 1}
    out |= {a + c + b[1:] for a, b in splits if b for c in LETTERS}
    out |= {a + c + b for a, b in splits for c in LETTERS}
    for x, y in CONFUSIONS:
        for s, t in ((x, y), (y, x)):
            i = w.find(s)
            while i != -1:
                out.add(w[:i] + t + w[i + len(s) :])
                i = w.find(s, i + 1)
    out.discard(w)
    return out


def load_dict(path: Path) -> set[str]:
    words = set()
    for line in path.read_text(errors="ignore").splitlines():
        line = line.strip()
        if line.isalpha() and line.isascii():
            words.add(line.lower())
    return words


def headwords() -> list[str]:
    corr = json.loads((ROOT / "corrections.json").read_text())
    fix = corr.get("en", {})
    out = []
    for p in sorted(OUT.glob("*.parsed.jsonl")):
        for line in p.read_text().splitlines():
            en = json.loads(line)["en"]
            out.append(fix.get(en, en).lower())
    return out


def main() -> None:
    words = load_dict(Path(sys.argv[1] if len(sys.argv) > 1 else "/usr/share/dict/american-english"))
    heads = headwords()
    freq = Counter(t for h in heads for t in WORD.findall(h))
    example: dict[str, str] = {}
    for h in heads:
        for t in WORD.findall(h):
            example.setdefault(t, h)

    def known(t: str) -> bool:
        return t in words or freq[t] >= 3

    def plural_ok(t: str) -> bool:
        # The word list has few plurals and -ing/-ed forms of technical words.
        for suf, rep in (("ies", "y"), ("es", ""), ("s", ""), ("ing", ""), ("ing", "e"), ("ed", ""), ("ed", "e"), ("er", ""), ("ly", "")):
            if t.endswith(suf) and known(t[: -len(suf)] + rep):
                return True
        return False

    rows = []
    for t, n in freq.items():
        if len(t) < 4 or n > 2 or known(t) or plural_ok(t):
            continue
        cands = [c for c in edits1(t) if known(c)]
        if not cands:
            continue
        cands.sort(key=lambda c: (-(c in words), -freq[c], c))
        best = cands[0]
        # Ambiguous: two equally good dictionary words, e.g. "tine" → line / tide / time.
        tied = [c for c in cands[1:] if (c in words) == (best in words) and freq[c] == freq[best]]
        rows.append((t, n, best, freq[best], "|".join(tied[:3]), example[t]))

    rows.sort(key=lambda r: (-r[3], r[0]))
    with (OUT / "spell.review.tsv").open("w") as f:
        f.write("word\tcount\tsuggest\tsuggest_count\tties\texample\n")
        for r in rows:
            f.write("\t".join(map(str, r)) + "\n")
    print(f"{len(freq)} distinct words, {len(rows)} suspects → out/spell.review.tsv")


# Hindi: only the slips OCR makes on Devanagari, never free edits, since many real words sit one
# letter apart (परिमित / अपरिमित). Each pair is tried both ways.
HI_SWAPS = [("ृ", "ू"), ("ा", "ो"), ("ष", "प"), ("ध", "थ"), ("ट्ट", "टट"), ("द्व", "दव"), ("द्ध", "दूध"), ("द्ध", "द्थ"), ("र्", "")]
HI_MARKS = ["ं", "़", "्", "ः", "ँ"]


def hi_edits(w: str) -> set[str]:
    out = set()
    for i in range(len(w) + 1):
        for m in HI_MARKS:
            out.add(w[:i] + m + w[i:])  # a dropped mark
        if i < len(w) and w[i] in HI_MARKS:
            out.add(w[:i] + w[i + 1 :])  # a stray mark
    for x, y in HI_SWAPS:
        for a, b in ((x, y), (y, x)):
            if not a:
                continue
            i = w.find(a)
            while i != -1:
                out.add(w[:i] + b + w[i + len(a) :])
                i = w.find(a, i + 1)
    out.discard(w)
    return out


def hindi() -> None:
    terms = [json.loads(line) for line in (OUT / "terms.jsonl").read_text().splitlines()]
    freq: Counter[str] = Counter()
    example: dict[str, str] = {}
    for t in terms:
        for x in t["tr"]:
            for w in HI_WORD.findall(x["text"]):
                freq[w] += 1
                example.setdefault(w, f"{t['en']} = {x['text']}")
    rows = []
    for w, n in freq.items():
        if n > 1 or len(w) < 3:
            continue
        cands = sorted((freq[c], c) for c in hi_edits(w) if freq[c] >= 5)
        if cands:
            rows.append((w, cands[-1][1], cands[-1][0], example[w]))
    rows.sort(key=lambda r: -r[2])
    with (OUT / "spell_hi.review.tsv").open("w") as f:
        f.write("word\tsuggest\tsuggest_count\texample\n")
        for r in rows:
            f.write("\t".join(map(str, r)) + "\n")
    print(f"{len(freq)} distinct Hindi words, {len(rows)} suspects → out/spell_hi.review.tsv")


HI_WORD = re.compile(r"[\u0900-\u097f]+")

if __name__ == "__main__":
    main()
    if (OUT / "terms.jsonl").exists():
        hindi()
