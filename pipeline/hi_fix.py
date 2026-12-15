"""Mend Hindi words that no print could hold: a vowel sign after a virama (क्ृ), one after a full vowel
(अ्र, अो), two vowel signs in a row, a sign at the start of a word, or a Vedic stress mark (अर्थ॑).
These come from OCR splitting one glyph in two, mostly on the older volumes, whose अ looks like अ्र.

Each broken word gets candidate readings from the slips OCR makes. A reading wins only when other
entries in the glossaries use it and clearly more than any rival; otherwise the word is left as the
scan has it (and flagged as a possible misreading), since a guess would look right and be wrong.
Words that are already well formed are never touched.
"""
from __future__ import annotations

import re
from collections import Counter

WORD = re.compile(r"[ऀ-ॿ]+")
VOWEL_SIGN = "ा-ौॢॣ"
SIGN = f"{VOWEL_SIGN}ँ-ः़्"
STRESS = re.compile("[॑-॔]")
BROKEN = re.compile(
    "[॑-॔]"  # Vedic stress marks: never in these glossaries
    f"|्[{VOWEL_SIGN}ँं़]"  # virama then a sign
    f"|[अ-औ][्{VOWEL_SIGN}]"  # full vowel then a virama or vowel sign
    f"|[{VOWEL_SIGN}][{VOWEL_SIGN}]"  # two vowel signs
    f"|^[{SIGN}]"  # a sign with nothing to sit on
)
# A full vowel written as अ + sign in the scan's text
VOWEL_JOIN = {"अा": "आ", "अो": "ओ", "अौ": "औ", "अे": "ए", "अै": "ऐ", "आे": "ओ", "आै": "औ", "एे": "ऐ"}
CONSONANT = "क-हक़-य़"
_CLUSTER = re.compile(f"((?:[{CONSONANT}]़?्)*[{CONSONANT}]़?)([{VOWEL_SIGN}ँं]*)॑")


# Sure repairs, made before any lookup: a doubled virama around a joiner (न्‍्यास), and ॒ between a
# doubled letter or a pair that is always joined (भट॒टी, सिद॒ध), which is the virama under the first.
_DOUBLE_VIRAMA = re.compile("\u094d[\u200c\u200d]?\u094d")
_PAIRS = "|".join(["(.)\u0952\\1", "ट\u0952ठ", "ड\u0952ढ", "द\u0952[धव]", "च\u0952छ", "त\u0952थ"])
_JOINED = re.compile(f"(?=[{CONSONANT}]\u0952[{CONSONANT}])(?:{_PAIRS})")


def sure(text: str) -> str:
    text = _DOUBLE_VIRAMA.sub("\u094d", text)
    return _JOINED.sub(lambda m: m.group(0).replace("\u0952", "\u094d"), text)


def broken(w: str) -> bool:
    return bool(BROKEN.search(w))


def candidates(w: str) -> set[str]:
    """Readings one OCR slip away from a broken word."""
    out: set[str] = set()
    for a, b in VOWEL_JOIN.items():
        if a in w:
            out.add(w.replace(a, b))
    # The old type's अ reads as अ्र or a bare ्र; श्र reads the same way.
    for m in re.finditer("अ्र|^्र", w):
        for rep in ("अ", "श्र", "प्र"):
            out.add(w[: m.start()] + rep + w[m.end() :])
    if w.startswith("्र"):
        for v, full in (("ा", "आ"), ("ौ", "औ"), ("ो", "ओ"), ("े", "ए"), ("ै", "ऐ")):
            if w[2:3] == v:
                out.add(full + w[3:])
    # ॑ is a stray mark or the reph (र्) printed over the letter before it; ॒ is a virama or ृ below it.
    if STRESS.search(w):
        out.add(STRESS.sub("", w))
        out.add(_CLUSTER.sub(lambda m: "र्" + m.group(1) + m.group(2), w, count=1))
        out.add(w.replace("\u093c\u0952", "\u094dर"))  # वक़॒ for वक्र
        i = w.find("\u0952")
        if i != -1:
            for rep in ("\u094d", "\u0943", "\u0941"):
                out.add(w[:i] + rep + w[i + 1 :])
    for i, ch in enumerate(w):
        nxt = w[i + 1 : i + 2]
        if ch == "्" and nxt and re.match(f"[{VOWEL_SIGN}ँं़]", nxt):
            out.add(w[:i] + w[i + 1 :])  # क्ृ → कृ
            if nxt == "ृ":
                out.add(w[:i] + "्र" + w[i + 2 :])  # क्ृ → क्र
            if i and w[i - 1] == "प":
                out.add(w[: i - 1] + "म" + w[i + 1 :])  # म read as प्ा (प्ानचित्र)
        if re.match(f"[{VOWEL_SIGN}]", ch) and nxt and re.match(f"[{VOWEL_SIGN}]", nxt):
            out.add(w[:i] + w[i + 1 :])
            out.add(w[: i + 1] + w[i + 2 :])
        if re.match("[अ-औ]", ch) and nxt and re.match(f"[्{VOWEL_SIGN}]", nxt):
            out.add(w[: i + 1] + w[i + 2 :])
    if w and re.match(f"[{SIGN}]", w[0]):
        out.add(w[1:])
        # the letter under the sign was lost (्वितीय for द्वितीय)
        if len(w) >= 3:
            out.update(chr(c) + w for c in range(0x0915, 0x093A))
    out.discard(w)
    return out


def letters(w: str) -> int:
    return len(re.findall("[अ-हक़-ॡ]", w))


_START = re.compile("[अ-हक़-ॡ]")


def compound(c: str, freq: Counter[str]) -> int:
    """How well a reading not in use reads as two words that are (अर्ध + दैनिक): the rarer part's count."""
    best = 0
    for i in range(2, len(c) - 1):
        a, b = c[:i], c[i:]
        if _START.match(b) and letters(a) >= 2 and letters(b) >= 3:
            best = max(best, min(freq[a], freq[b]))
    return best


def pick(scored: list[tuple[int, str]], floor: int) -> str | None:
    good = sorted(x for x in scored if x[0] >= floor)
    if not good:
        return None
    n, c = good[-1]
    rival = good[-2][0] if len(good) > 1 else 0
    return c if n >= 3 * rival else ""


def best(w: str, freq: Counter[str]) -> str:
    seen, frontier = {w}, {w}
    # two rounds: a word can carry two slips (अ्रनुभव॑)
    for _ in range(2):
        frontier = {c for f in frontier for c in candidates(f)} - seen
        seen |= frontier
        ok = [c for c in frontier if not broken(c) and letters(c) >= 3]
        r = pick([(freq[c], c) for c in ok], 5)
        if r is None:
            # a compound the glossaries print only once; both halves must be common
            r = pick([(compound(c, freq), c) for c in ok if not freq[c]], 20)
        if r is not None:
            return r or w
    return w


# The old typeface's अ looks like श्र to the OCR ("श्रधिकार", "श्रौद्योगिक"). The word is well formed,
# so only the other entries can tell: take the अ/आ/ओ/औ reading when it is in use and far more common.
_OLD_A = [("श्रा", "आ"), ("श्रो", "ओ"), ("श्रौ", "औ"), ("श्र", "अ")]
_SIGN_NEXT = re.compile("[\u093e-\u094d]")


def old_type(w: str, freq: Counter[str]) -> str:
    if letters(w) < 3 or not w.startswith("श्र"):
        return w
    for a, b in _OLD_A:
        if w.startswith(a):
            c = b + w[len(a):]
            # अ cannot take a vowel sign: "श्रेणी" is not "अेणी"
            if b == "अ" and _SIGN_NEXT.match(c, 1):
                return w
            # a volume set in the old type uses श्र throughout, so a common अ reading only needs to lead
            ok = (freq[c] >= 5 and freq[c] >= 3 * max(freq[w], 1)) or (freq[c] >= 20 and freq[c] > freq[w])
            return c if ok else w
    return w


# The old typeface's reph (र् over the letter) reads as an anusvara after it: "परिवतंन" for परिवर्तन,
# "स्पशं" for स्पर्श. Again only the other entries can tell, so the र् reading must be common.
_REPH = re.compile("([\u0915-\u0939\u0958-\u095f]\u093c?)([\u093e-\u094c]?)\u0902")


def reph(w: str, freq: Counter[str]) -> str:
    if letters(w) < 3 or "\u0902" not in w:
        return w
    n = max(freq[w], 1)
    cands = {w[: m.start()] + "र्" + m.group(1) + m.group(2) + w[m.end():] for m in _REPH.finditer(w)}
    r = pick([(freq[c], c) for c in cands if freq[c] >= 3 * n], 5)
    return r or w


class HiFixer:
    def __init__(self, texts: list[str]):
        self.freq: Counter[str] = Counter(x for t in texts for x in WORD.findall(sure(t)) if not broken(x))
        self.memo: dict[str, str] = {}
        self.changed: Counter[tuple[str, str]] = Counter()

    def word(self, w: str) -> str:
        if not broken(w):
            r = reph(old_type(w, self.freq), self.freq)
            if r != w:
                self.changed[(w, r)] += 1
            return r
        if w not in self.memo:
            self.memo[w] = best(w, self.freq)
        r = self.memo[w]
        if r != w:
            self.changed[(w, r)] += 1
        return r

    def __call__(self, text: str) -> str:
        text = sure(text)
        return WORD.sub(lambda m: self.word(m.group()), text)
