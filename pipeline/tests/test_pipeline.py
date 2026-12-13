"""Unit tests for the archive parser and SQL builder (no network, no raw files)."""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import pytest  # noqa: E402

from build_sql import norm_en, prefix2  # noqa: E402
from hocr import Page, Word  # noqa: E402
from parse_archive import Line, clean_en, parse_page, script, split_hi  # noqa: E402


def line(*texts: str, x: int = 100, y: int = 100) -> Line:
    words, cx = [], x
    for t in texts:
        words.append(Word(cx, y, cx + 10 * len(t), y + 20, 95, t, 0))
        cx += 10 * len(t) + 8
    return Line(x, y, y + 20, words)


# ---------- normalisation (must match packages/shared/src/normalise.ts) ----------

@pytest.mark.parametrize(
    "raw, want",
    [
        ("Algorithm", "algorithm"),
        ("  Binary-search  tree ", "binary search tree"),
        ("Banker's algorithm", "banker s algorithm"),
        ("ﬁle", "file"),  # NFKC ligature
        ("α-decay", "decay"),
    ],
)
def test_norm_en(raw: str, want: str) -> None:
    assert norm_en(raw) == want


def test_prefix2_ignores_spaces() -> None:
    assert prefix2("a b") == "ab"
    assert prefix2("x") == "x"


# ---------- script detection ----------

def test_script() -> None:
    assert script("algorithm") == "en"
    assert script("कलन विधि") == "hi"
    assert script("123 --") == "x"


# ---------- English cleanup ----------

def test_clean_en_drops_cross_reference() -> None:
    assert clean_en([line("abacus"), line("(=", "counting", "frame)")]) == "abacus"


def test_clean_en_joins_hyphenated_wrap() -> None:
    assert clean_en([line("hydrometeorologic-"), line("al", "data")]) == "hydrometeorological data"


def test_clean_en_strips_trailing_punct() -> None:
    assert clean_en([line("bandwidth,")]) == "bandwidth"


# ---------- Hindi splitting ----------

def test_split_hi_commas_and_dedupe() -> None:
    assert split_hi([line("कलन", "विधि,", "एल्गोरिथ्म,", "कलन", "विधि")]) == ["कलन विधि", "एल्गोरिथ्म"]


def test_split_hi_numbered_senses() -> None:
    assert split_hi([line("1.", "कक्षा", "2.", "वर्ग")]) == ["कक्षा", "वर्ग"]


def test_split_hi_keeps_commas_inside_parentheses() -> None:
    assert split_hi([line("पद", "(क,", "ख)")]) == ["पद (क, ख)"]


def test_split_hi_drops_latin_ocr_junk() -> None:
    assert split_hi([line("Ra", "उपग्रह")]) == ["उपग्रह"]


# ---------- page layout ----------

EN = ["orbit", "orbital", "satellite", "sensor", "signal", "spectrum", "star", "sun", "tide", "zenith"]
HI = ["कक्षा", "कक्षीय", "उपग्रह", "संवेदक", "संकेत", "स्पेक्ट्रम", "तारा", "सूर्य", "ज्वार", "खमध्य"]


def page_from(rows: list[tuple[int, int, str]]) -> Page:
    words = [Word(x, y, x + 10 * len(t), y + 20, 95, t, i) for i, (x, y, t) in enumerate(rows)]
    return Page(leaf=7, width=1400, height=1800, words=words)


def two_pair_page() -> Page:
    rows: list[tuple[int, int, str]] = []
    for i, (en, hi) in enumerate(zip(EN, HI)):
        y = 100 + i * 60
        rows += [(100, y, en), (400, y, hi), (750, y, en + "s"), (1050, y, hi + "एँ")]
    # indented lowercase continuation of the last left-column headword
    rows.append((130, 100 + 9 * 60 + 28, "angle"))
    return page_from(rows)


def test_parse_page_two_pair_columns() -> None:
    entries = parse_page(two_pair_page())
    got = {clean_en(e.en_lines): split_hi(e.hi_lines) for e in entries}
    assert got["orbit"] == ["कक्षा"]
    assert got["satellites"] == ["उपग्रहएँ"]
    assert got["zenith angle"] == ["खमध्य"]
    assert len(entries) == 20
    assert all(e.page == 7 for e in entries)


def test_parse_page_skips_reverse_index() -> None:
    rows = []
    for i, (en, hi) in enumerate(zip(EN, HI)):
        y = 100 + i * 60
        rows += [(100, y, hi), (400, y, en), (750, y, hi), (1050, y, en)]
    assert parse_page(page_from(rows)) == []


def test_parse_page_ignores_sparse_pages() -> None:
    assert parse_page(page_from([(100, 100, "Preface")])) == []


def test_fix_words_keeps_surroundings() -> None:
    from build_sql import fix_words

    words = {"svstem": "system", "tranfer": "transfer"}
    assert fix_words("data collection svstem", words) == "data collection system"
    assert fix_words("tranfer-rate (svstem)", words) == "transfer-rate (system)"
    assert fix_words("systematic", words) == "systematic"


def test_fix_hi_words_whole_words_only() -> None:
    from build_sql import fix_hi_words

    words = {"सकेत": "संकेत"}
    assert fix_hi_words("सकेत संक्रिया", words) == "संकेत संक्रिया"
    assert fix_hi_words("असकेत", words) == "असकेत"
