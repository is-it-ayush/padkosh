"""Unit tests for the archive parser and SQL builder (no network, no raw files)."""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import pytest  # noqa: E402

import json  # noqa: E402

from build_sql import hi_key, norm_en, norm_hi, prefix2, strip_hi_specks  # noqa: E402
from hocr import Page, Word  # noqa: E402
import parse_archive as P  # noqa: E402
from parse_archive import (  # noqa: E402
    Entry,
    Line,
    apply_relines,
    line_box,
    clean_en,
    code_table,
    indented_flags,
    looks_garbled,
    parse_page,
    script,
    split_hi,
    fix_digits,
    strip_codes,
)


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


@pytest.mark.parametrize(
    ("en", "want"),
    [
        ("g0ssypinus", "gossypinus"),
        ("go0se-neck", "goose-neck"),
        ("cosmic ray P19 telescope", "cosmic ray telescope"),
        ("work 4nthr0p", "work"),
        ("helical B0/", "helical"),
        ("subscribed capital C0m", "subscribed capital Com"),
        ("carbon-14 dating", "carbon-14 dating"),
        ("tetracosane 1-ol", "tetracosane 1-ol"),
        ("S.0.S. message", "S.O.S. message"),
        ("data 1/O instruction", "data I/O instruction"),
    ],
)
def test_fix_digits(en: str, want: str) -> None:
    assert fix_digits(en) == want


@pytest.mark.parametrize(
    ("words", "want"),
    [
        (["G!", "हिमभित्ति"], ["हिमभित्ति"]),
        (["Pi)", "घर्षणी", "कर्षण"], ["घर्षणी कर्षण"]),
        (["मानक", "(सूचना", "ae)"], ["मानक (सूचना)"]),
        (["वर्ग", "(afer", "मे)"], ["वर्ग (मे)"]),
        (["मंदामंद", "(vb.)", "करना"], ["मंदामंद (vb.) करना"]),
        (["2-अतुल्यकाली", "संक्रिया"], ["2-अतुल्यकाली संक्रिया"]),
        (["शोषक", "a4,", "अवशोषक", "गर्त"], ["शोषक", "अवशोषक गर्त"]),
    ],
)
def test_split_hi_drops_latin_specks(words: list[str], want: list[str]) -> None:
    assert split_hi([line(*words)]) == want


def test_strip_codes_drops_quote_left_behind() -> None:
    assert strip_codes("Canis lupus’ Zl", {"Zl": "zoology"}) == ("Canis lupus", ["zoology"])


@pytest.mark.parametrize(
    ("words", "want"),
    [
        (["Canis", "lupus’"], "Canis lupus"),
        (["disintegrating’", "agent"], "disintegrating agent"),
        (["choking", "coil", "Phy’"], "choking coil Phy"),
        (["Boltzmann’s", "constant"], "Boltzmann’s constant"),
        (["farmers’", "market"], "farmers’ market"),
        (["‘a’", "priori"], "‘a’ priori"),
    ],
)
def test_clean_en_drops_speck_quote(words: list[str], want: str) -> None:
    assert clean_en([line(*words)]) == want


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


def test_split_hi_slash_only_when_asked() -> None:
    assert split_hi([line("उपस्कर-अधिकारी/इक्विपमेंट", "अफसर")], slash=True) == ["उपस्कर-अधिकारी", "इक्विपमेंट अफसर"]
    assert split_hi([line("परिपालन", "अधिकारी|कार्यान्वयन")], slash=True) == ["परिपालन अधिकारी", "कार्यान्वयन"]
    assert split_hi([line("क/ख")]) == ["क/ख"]


def test_split_hi_specks_only_when_asked() -> None:
    assert split_hi([line("ट", "विद्युत-परिपथ")], specks=True) == ["विद्युत-परिपथ"]
    assert split_hi([line("पश्च", "ल")]) == ["पश्च ल"]  # dark l, in linguistics


def test_split_hi_drops_watermark_and_stray_bracket() -> None:
    assert split_hi([line("CC-0", "अवकाश]")]) == ["अवकाश"]


# ---------- subject codes and noisy headwords ----------

CODES = code_table(
    {"Gl": {"slug": "geology", "ocr": ["Gi"]}, "Gg": {"slug": "geography"}, "Pol. Sc.": {"slug": "political-science"}},
    ["Sc"],
)


def test_code_table_keys_two_word_codes_with_a_space() -> None:
    assert CODES["Gi"] == "geology" and CODES["Sc"] == ""
    assert strip_codes("federal state Pol. Sc.", {**CODES, "Pol Sc": "political-science"}) == (
        "federal state",
        ["political-science"],
    )


def test_strip_codes_mid_line_and_misread() -> None:
    assert strip_codes("horizontal control Gi, Gg survey", CODES) == ("horizontal control survey", ["geology", "geography"])
    assert strip_codes("scale Sc.", CODES) == ("scale", [])


def test_looks_garbled() -> None:
    assert not looks_garbled("basis of a vector space")
    assert not looks_garbled("Fe ion")
    assert not looks_garbled("erosion by snow and ice")
    assert looks_garbled("cloth printing clotting cloud band")
    assert looks_garbled("duodenal vein vein")
    assert looks_garbled("back ack edge edge Ss")
    assert looks_garbled("hesitation form ees x")
    assert looks_garbled("apraxia iz")


def test_indented_flags_follow_a_drifting_margin() -> None:
    # A skewed scan: the margin drifts right 3px a line, one line is truly indented.
    xs = [100, 103, 106, 140, 112, 115, 118, 121]
    lines = [Line(x, 100 + i * 30, 120 + i * 30, []) for i, x in enumerate(xs)]
    assert indented_flags(lines, 10) == [False, False, False, True, False, False, False, False]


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


# ---------- Hindi keys: same fixtures as packages/shared/src/hindi.test.ts ----------

HI_FIXTURES = json.loads((Path(__file__).resolve().parents[2] / "packages/shared/src/hindi.fixtures.json").read_text())


@pytest.mark.parametrize("raw,norm,key", HI_FIXTURES)
def test_hindi_matches_the_web_app(raw: str, norm: str, key: str) -> None:
    assert norm_hi(raw) == norm
    assert hi_key(norm) == key


def test_relines_fill_a_cut_off_term():
    # "rough firing": eng+hin OCR read रूक्ष as "Fa"; the Hindi-only re-reading has it
    hi = line("Fa", "तापन")
    e = Entry([line("rough", "firing")], [hi])
    assert apply_relines([e], [[*line_box(hi), "रूक्ष तापन"]]) == 1
    assert split_hi(e.hi_lines) == ["रूक्ष तापन"]


@pytest.mark.parametrize("text", ["स्थूल-चित्र", "(४, छपाई, मुद्रण", "रूक्ष ta", "्रिविम तापन", "तापन"])
def test_relines_kept_out_when_unsure(text):
    # drops a word the first reading had, digits or Latin, a broken bracket, a cut-off letter
    hi = line("Fa", "तापन")
    e = Entry([line("rough", "firing")], [hi])
    if text == "तापन":
        hi = line("Fa", "तापन", "लोहा")
        e = Entry([line("x")], [hi])
    assert apply_relines([e], [[*line_box(hi), text]]) == 0


def test_fix_tail_only_touches_the_last_word():
    subjects = {"Phy": {"slug": "physics", "ocr_tail": ["Pig", "Pty"]}, "Bot": {"slug": "botany", "ocr_tail": ["Bat"]}}
    words = {"Jens": "lens", "How": "flow"}
    assert P.fix_tail("absolute coulomb Pig", subjects, words) == ("absolute coulomb", ["physics"])
    assert P.fix_tail("contact Jens", subjects, words) == ("contact lens", [])
    assert P.fix_tail("isentropic How", subjects, words) == ("isentropic flow", [])
    # not after a capital, not mid-line, not a one-word headword
    assert P.fix_tail("Guinea Pig", subjects, words) == ("Guinea Pig", [])
    assert P.fix_tail("Pig iron", subjects, words) == ("Pig iron", [])
    assert P.fix_tail("Bat", subjects, words) == ("Bat", [])


def test_strip_hi_specks_takes_marks_off_word_edges_only():
    assert strip_hi_specks("_अपाकुंचन") == "अपाकुंचन"
    assert strip_hi_specks("उन्मूलनवादी' आंदोलन") == "उन्मूलनवादी आंदोलन"
    assert strip_hi_specks("“ध्वानिक ऊर्जिकी") == "ध्वानिक ऊर्जिकी"
    assert strip_hi_specks("है बीजीय अवयव. ˆ") == "है बीजीय अवयव."
    # inside a word, printed marks and bracket pairs stay
    assert strip_hi_specks("भूभाग'प्रतिरप") == "भूभाग'प्रतिरप"
    assert strip_hi_specks("अपसंवर्ध* (vb.) [क]") == "अपसंवर्ध* (vb.) [क]"
