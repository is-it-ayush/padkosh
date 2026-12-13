"""Minimal hOCR reader: yields pages of words with bounding boxes."""
from __future__ import annotations

import html
import re
from dataclasses import dataclass
from pathlib import Path

_PAGE = re.compile(r'<div class="ocr_page" id="page_(\d+)" title="[^"]*?bbox (\d+) (\d+) (\d+) (\d+)')
_LINE = re.compile(r'<span class="ocr_line" id="line_[^"]*" title="bbox (\d+) (\d+) (\d+) (\d+)')
_WORD = re.compile(r'<span class="ocrx_word" id="word_[^"]*" title="bbox (\d+) (\d+) (\d+) (\d+); x_wconf (\d+)[^"]*"[^>]*>(.*?)</span>')
_TOKEN = re.compile("|".join(f"(?P<{n}>{p.pattern})" for n, p in [("page", _PAGE), ("line", _LINE), ("word", _WORD)]))
_TAG = re.compile(r"<[^>]+>")


@dataclass(slots=True)
class Word:
    x0: int
    y0: int
    x1: int
    y1: int
    conf: int
    text: str
    line: int  # running line id within the page

    @property
    def yc(self) -> float:
        return (self.y0 + self.y1) / 2


@dataclass(slots=True)
class Page:
    leaf: int
    width: int
    height: int
    words: list[Word]


def read_hocr(path: Path) -> list[Page]:
    src = path.read_text(encoding="utf-8")
    pages: list[Page] = []
    line_id = -1
    for m in _TOKEN.finditer(src):
        if m.group("page"):
            g = _PAGE.match(m.group(0)).groups()  # type: ignore[union-attr]
            pages.append(Page(int(g[0]), int(g[3]), int(g[4]), []))
            line_id = -1
        elif m.group("line"):
            line_id += 1
        else:
            g = _WORD.match(m.group(0)).groups()  # type: ignore[union-attr]
            text = html.unescape(_TAG.sub("", g[5])).strip()
            if text and pages:
                pages[-1].words.append(Word(int(g[0]), int(g[1]), int(g[2]), int(g[3]), int(g[4]), text, line_id))
    return pages
