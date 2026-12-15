"""Mending Hindi words OCR broke into impossible spellings."""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from collections import Counter  # noqa: E402

from hi_fix import HiFixer, broken, old_type  # noqa: E402

CORPUS = ["अनुभव"] * 6 + ["श्रवण"] * 6 + ["अर्ध"] * 6 + ["सिद्धांत"] * 6 + ["मानचित्र"] * 6 + ["संस्कृति"] * 6 + ["क्षेत्र"] * 6


def test_well_formed_words_are_never_touched():
    f = HiFixer(CORPUS + ["पानचित्र"] * 50)
    assert f("परिमित अपरिमित पानचित्र") == "परिमित अपरिमित पानचित्र"
    assert not broken("श्रमिक") and not broken("द्वितीय")


def test_old_type_a_and_stray_marks_use_the_reading_in_use():
    f = HiFixer(CORPUS)
    assert f("अ्रनुभव") == "अनुभव"
    assert f("अ्रवण") == "श्रवण"
    assert f("अध॑") == "अर्ध"  # ॑ is the reph printed over the letter
    assert f("सिद॒धांत") == "सिद्धांत"
    assert f("प्ानचित्र") == "मानचित्र"
    assert f("संस्क्ृति") == "संस्कृति"
    assert f("्षेत्र") == "क्षेत्र"


def test_unknown_or_close_calls_stay_as_read():
    assert HiFixer(CORPUS)("पौिवर्तन") == "पौिवर्तन"
    # two readings in similar use: no guess
    f = HiFixer(["अवण"] * 6 + ["श्रवण"] * 6)
    assert f("अ्रवण") == "अ्रवण"
    # too rare to trust
    assert HiFixer(["अनुभव"] * 2)("अ्रनुभव") == "अ्रनुभव"


def test_sure_repairs_need_no_lookup():
    f = HiFixer([])
    assert f("न्‍्यास भट॒टी सिद॒धांत टिड॒डा") == "न्यास भट्टी सिद्धांत टिड्डा"
    assert HiFixer(["वक्र"] * 6)("ताप वक़॒") == "ताप वक्र"


def test_old_type_a_read_as_shra():
    freq = Counter({"अधिकार": 191, "श्रधिकार": 8, "औद्योगिक": 97, "श्रौद्योगिक": 5, "श्रवण": 95, "अवण": 6, "श्रेणी": 300})
    assert old_type("श्रधिकार", freq) == "अधिकार"
    assert old_type("श्रौद्योगिक", freq) == "औद्योगिक"
    assert old_type("श्रवण", freq) == "श्रवण"
    assert old_type("श्रेणी", freq) == "श्रेणी"


def test_reph_read_as_anusvara():
    from hi_fix import reph

    freq = Counter({"परिवर्तन": 296, "परिवतंन": 29, "स्पर्श": 139, "अंतर": 500, "संत": 3})
    assert reph("परिवतंन", freq) == "परिवर्तन"
    assert reph("स्पशं", freq) == "स्पर्श"
    assert reph("अंतर", freq) == "अंतर"
    assert reph("संत", freq) == "संत"
