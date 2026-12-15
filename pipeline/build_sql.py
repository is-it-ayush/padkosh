"""Merge parsed glossary entries, apply corrections, and emit D1 SQL.

Outputs:
  out/terms.jsonl   one merged term per line (for inspection / other tools)
  ../data/seed.sql  full reload of domains, sources, terms, translations, meta (committed)
"""
from __future__ import annotations

import hashlib
import json
import re
import sys
import unicodedata
from pathlib import Path
from urllib.parse import quote

sys.path.insert(0, str(Path(__file__).resolve().parent))
from hi_fix import HiFixer  # noqa: E402

ROOT = Path(__file__).resolve().parent
OUT = ROOT / "out"
DATA = ROOT.parent / "data"
BATCH = 150


def norm_en(s: str) -> str:
    """Must stay identical to packages/shared/src/normalise.ts."""
    s = unicodedata.normalize("NFKC", s).lower()
    s = re.sub(r"[^a-z0-9]+", " ", s)
    return s.strip()


_SQL_ROW = re.compile(r"^\((\d+),'((?:[^']|'')*)'")
_TERM_ROW = re.compile(r"^\((\d+),'(?:[^']|'')*','((?:[^']|'')*)','(?:[^']|'')*',(\d+)\)")


def previous_ids() -> dict[tuple[str, str], int]:
    """(en_norm, domain slug) -> term id from the last data/seed.sql, so /term/{id} links keep
    pointing at the same term when the data is rebuilt. Terms that are new get ids after the last."""
    seed = DATA / "seed.sql"
    if not seed.exists():
        return {}
    slugs: dict[str, str] = {}
    ids: dict[tuple[str, str], int] = {}
    table = ""
    for line in seed.read_text().splitlines():
        if line.startswith("INSERT INTO "):
            table = line.split()[2]
        elif table == "domains" and (m := _SQL_ROW.match(line)):
            slugs[m.group(1)] = m.group(2).replace("''", "'")
        elif table == "terms" and (m := _TERM_ROW.match(line)):
            ids[(m.group(2).replace("''", "'"), slugs[m.group(3)])] = int(m.group(1))
    return ids


def sql_values(line: str) -> list:
    """The values of one "(…)," row in seed.sql: ints, strings and None."""
    out, i, body = [], 0, line.rstrip(",;")[1:-1]
    while i < len(body):
        if body[i] == "'":
            j, buf = i + 1, []
            while True:
                k = body.index("'", j)
                buf.append(body[j:k])
                if body[k + 1 : k + 2] == "'":
                    buf.append("'")
                    j = k + 2
                else:
                    break
            out.append("".join(buf))
            i = k + 2
        else:
            k = body.find(",", i)
            k = len(body) if k < 0 else k
            v = body[i:k]
            out.append(None if v == "NULL" else int(v))
            i = k + 1
    return out


def read_seed(text: str) -> tuple[dict[int, str], dict[int, set], dict[int, int]]:
    """From a seed.sql: term id -> domain slug, term id -> its readings (text, source, leaf), and
    the moved rows it carried."""
    slugs: dict[int, str] = {}
    dom: dict[int, str] = {}
    readings: dict[int, set] = {}
    moved: dict[int, int] = {}
    table = ""
    for line in text.splitlines():
        if line.startswith("INSERT"):
            table = line.split()[2] if line.startswith("INSERT INTO ") else ""
            continue
        if not line.startswith("("):
            continue
        v = sql_values(line)
        if table == "domains":
            slugs[v[0]] = v[1]
        elif table == "terms":
            dom[v[0]] = slugs[v[4]]
        elif table == "translations":
            readings.setdefault(v[0], set()).add((v[2], v[3], v[5]))
        elif table == "moved":
            moved[v[0]] = v[1]
    return dom, readings, moved


def find_moved(bases: list[str], term_rows: list[tuple], tr_rows: list[tuple], slug_of: dict[int, str]) -> dict[int, int]:
    """old id -> new id for terms in earlier seeds that are gone now. A gone term maps to the one
    current term in its subject that holds all its readings (same text, source and print page)."""
    live = {r[0] for r in term_rows}
    dom_now = {r[0]: slug_of[r[4]] for r in term_rows}
    holders: dict[tuple, set[int]] = {}
    by_text: dict[str, set[int]] = {}
    for r in tr_rows:
        holders.setdefault((r[2], r[3], r[5]), set()).add(r[0])
        by_text.setdefault(r[2], set()).add(r[0])
    moved: dict[int, int] = {}
    for text in bases:
        dom, readings, carried = read_seed(text)
        moved.update(carried)
        for old, rs in readings.items():
            if old in live or old in moved:
                continue
            cands: set[int] = set()
            # Same readings; failing that (merged into a term that had the text from another
            # glossary), the same Hindi texts.
            for key, idx in ((lambda x: x, holders), (lambda x: x[0], by_text)):
                cands = set.intersection(*(idx.get(key(x), set()) for x in rs))
                cands = {c for c in cands if dom_now[c] == dom[old]}
                if cands:
                    break
            if len(cands) == 1:
                moved[old] = cands.pop()
    # Follow chains (a term that moved twice) and drop ids that are live again.
    for old in list(moved):
        seen = {old}
        while moved[old] not in live and moved[old] in moved and moved[old] not in seen:
            seen.add(moved[old])
            moved[old] = moved[moved[old]]
    return {o: n for o, n in moved.items() if o not in live and n in live}


def prefix2(n: str) -> str:
    return n.replace(" ", "")[:2]


# A half nasal before a consonant of its own class is written either way: चन्द्र = चंद्र.
_HALF_NASAL = re.compile("ङ्(?=[क-ङ])|ञ्(?=[च-ञ])|ण्(?=[ट-ण])|न्(?=[त-न])|म्(?=[प-म])")


def norm_hi(s: str) -> str:
    """Must stay identical to normaliseHi in packages/shared/src/hindi.ts."""
    s = unicodedata.normalize("NFC", unicodedata.normalize("NFD", s).replace("\u093c", ""))
    s = s.replace("\u0901", "\u0902").replace("\u200c", "").replace("\u200d", "")
    s = _HALF_NASAL.sub("\u0902", s)
    return re.sub(r"[^\u0900-\u0963\u0966-\u097f0-9]+", " ", s).strip()


_HI_LETTER = re.compile(r"[\u0905-\u0939\u0960\u0961]")


def hi_key(n: str) -> str:
    """Must stay identical to hiKey in packages/shared/src/hindi.ts."""
    out, letters = "", 0
    for ch in n:
        if ch == "\u094d":
            if letters == 1 and not out.endswith("\u094d"):
                out += ch
            continue
        if not _HI_LETTER.match(ch):
            continue
        if letters == 2:
            break
        out += ch
        letters += 1
    return out if letters == 2 else ""


def q(v: object) -> str:
    if v is None:
        return "NULL"
    if isinstance(v, int):
        return str(v)
    return "'" + str(v).replace("'", "''") + "'"


def inserts(table: str, cols: list[str], rows: list[tuple], by_id: bool = False) -> list[str]:
    """Batches of BATCH rows. With by_id, rows go in order of their first column (a term id) and a
    batch holds one block of ids, so changing a term only touches its own batch in seed.sql."""
    if by_id:
        rows = sorted(rows, key=lambda r: r[0])
        chunks: dict[int, list[tuple]] = {}
        for r in rows:
            chunks.setdefault((r[0] - 1) // BATCH, []).append(r)
        groups = list(chunks.values())
    else:
        groups = [rows[i : i + BATCH] for i in range(0, len(rows), BATCH)]
    out = []
    for chunk in groups:
        vals = ",\n".join("(" + ",".join(q(v) for v in r) + ")" for r in chunk)
        out.append(f"INSERT INTO {table} ({','.join(cols)}) VALUES\n{vals};")
    return out


# A lowercase "a" before a word is a mark from the margin or the next column that the OCR
# read as a letter. No CSTT headword starts with the article; these Latin phrases are the exceptions.
_STRAY_A = re.compile(r"^a[.,:)]? (?=[A-Za-z]{2})(?!(?:priori|posteriori|fortiori|parte|cappella|capella|la|mensa|vinculo|tergo|minori|maiori|majori|verbis)\b)")


def strip_stray(en: str) -> str:
    return _STRAY_A.sub("", en)


_BREAK = re.compile(r"([A-Za-z]+)- ([a-z]+)")


def join_breaks(en: str, vocab: set[str], words: dict[str, int]) -> str:
    """Undo hyphens left by a line break in the print ("expres- sionism"). Join when the glossaries
    print the joined word whole; keep the hyphen when they print the hyphenated pair ("commander-in-
    chief") or both halves are common words ("water- crystal"); otherwise join."""
    def fix(m: re.Match) -> str:
        a, b = m.group(1), m.group(2)
        al = a.lower()
        if words.get(al + b, 0):
            return a + b
        if f"{al}-{b}" in vocab or (words.get(al, 0) >= 3 and words.get(b, 0) >= 3):
            return f"{a}-{b}"
        return a + b
    return _BREAK.sub(fix, en)


def fix_words(en: str, words: dict[str, str]) -> str:
    """Replace OCR-misspelt words (corrections.json en_words), keeping everything around them."""
    if not words:
        return en
    return re.sub(r"[A-Za-z]+", lambda m: words.get(m.group().lower(), m.group()), en)


# Marks the scan left on the edge of a Hindi word: quotes, "_", "!", "[", ">", "$" and the like.
# None is part of a Devanagari word. "*", "+", "()" and "(vb.)" are left alone: those are printed.
_SPECK = "'\"“”‘’_!>[]ˆ#$&€|?~`"


def strip_hi_specks(text: str) -> str:
    """Take scan specks off the edges of Hindi words ("_अपाकुंचन", "उन्मूलनवादी' आंदोलन"), and drop
    a token that is only specks. A speck inside a word is left there and flagged (build-db.mjs)."""
    out = []
    for tok in text.split():
        core = tok.strip(_SPECK)
        if not core:
            continue
        if re.search("[\u0900-\u097f]", core):
            # a bracket pair is the print's own ("[क]"), so keep it
            if not ("[" in tok and "]" in tok):
                tok = core
        out.append(tok)
    return " ".join(out)


def fix_hi_words(text: str, words: dict[str, str]) -> str:
    """Replace OCR-misread Hindi words (corrections.json hi_words). Same word pattern as spellcheck.py."""
    if not words:
        return text
    return re.sub(r"[\u0900-\u097f]+", lambda m: words.get(m.group(), m.group()), text)


def item_url(sources: dict, g: dict) -> str:
    return f"https://archive.org/details/{g['item']}" if "item" in g else sources["item_url"]


def scan_url(sources: dict, g: dict) -> str:
    """The archive.org viewer at one scan; {n} is the 0-based leaf. Items holding several books
    (the first six glossaries) need the book's file name in the path."""
    if "item" in g:
        return f"https://archive.org/details/{g['item']}/page/n{{n}}/mode/1up"
    return f"https://archive.org/details/{sources['item']}/{quote(g['base'])}/page/n{{n}}/mode/1up"


def load_corrections() -> dict:
    p = ROOT / "corrections.json"
    return json.loads(p.read_text()) if p.exists() else {"en": {}, "drop": []}


def main() -> None:
    sources = json.loads((ROOT / "sources.json").read_text())
    corr = load_corrections()
    en_fix: dict[str, str] = corr.get("en", {})
    en_words: dict[str, str] = corr.get("en_words", {})
    hi_words: dict[str, str] = corr.get("hi_words", {})
    drop = {norm_en(x) for x in corr.get("drop", [])}
    drop_re = [re.compile(x) for x in corr.get("drop_regex", [])]

    # "hold": parsed but not good enough to publish yet.
    live = [g for g in sources["glossaries"] if not g.get("hold")]
    domains: dict[str, dict] = {}
    for g in live:
        domains.setdefault(g["domain"], {"slug": g["domain"], "name_en": g["domain_en"], "name_hi": g["domain_hi"]})
    for sub in (x for group in sources.get("subjects", {}).values() for x in group.values()):
        domains.setdefault(sub["slug"], {"slug": sub["slug"], "name_en": sub["name_en"], "name_hi": sub["name_hi"]})
    merge: dict[str, str] = sources.get("merge", {})
    fields: dict[str, str] = sources.get("fields", {})
    source_ids = {g["id"]: i + 1 for i, g in enumerate(sources["glossaries"])}

    # Hyphenated pairs and whole words the glossaries print, to tell a real hyphen from a line break.
    vocab: set[str] = set()
    whole: dict[str, int] = {}
    hi_texts: list[str] = []
    for g in live:
        path = OUT / f"{g['id']}.parsed.jsonl"
        if path.exists():
            for line in path.read_text().splitlines():
                r = json.loads(line)
                hi_texts += [fix_hi_words(strip_hi_specks(unicodedata.normalize("NFC", h)), hi_words) for h in r["hi"]]
                en = r["en"].lower()
                vocab.update(f"{a}-{b}" for a, b in re.findall(r"(?=(?<![a-z])([a-z]+)-([a-z]+)(?![a-z]))", en))
                for w in re.findall(r"(?<![-a-z])[a-z]{2,}(?![-a-z])", en):
                    whole[w] = whole.get(w, 0) + 1

    # Hindi words OCR broke into impossible spellings, mended where the other entries agree (hi_fix.py).
    hi_fix = HiFixer(hi_texts)
    terms: dict[tuple[str, str], dict] = {}
    for g in live:
        path = OUT / f"{g['id']}.parsed.jsonl"
        if not path.exists():
            sys.exit(f"missing {path}; run parse_archive.py first")
        for line in path.read_text().splitlines():
            r = json.loads(line)
            if any(rx.search(r["en"]) for rx in drop_re):
                continue
            en = fix_words(join_breaks(strip_stray(en_fix.get(r["en"], r["en"])), vocab, whole), en_words)
            n = norm_en(en)
            if not n or n in drop:
                continue
            dom = merge.get(r["domain"], r["domain"])
            key = (n, dom)
            t = terms.setdefault(key, {"en": en, "en_norm": n, "domain": dom, "tr": []})
            seen = {x["text"] for x in t["tr"]}
            for hi in r["hi"]:
                hi = hi_fix(fix_hi_words(strip_hi_specks(unicodedata.normalize("NFC", hi)), hi_words))
                if not hi:
                    continue
                if hi not in seen:
                    t["tr"].append(
                        {"lang": "hi", "text": hi, "source": g["id"], "page": r["page"] or None, "leaf": r.get("leaf")}
                    )
                    seen.add(hi)

    ordered = sorted(terms.values(), key=lambda t: (t["en_norm"], t["domain"]))
    # Only domains that have terms (a glossary split into subject codes may leave its own empty).
    used = {t["domain"] for t in ordered}
    domains = {k: v for k, v in domains.items() if k in used}
    domain_ids = {slug: i + 1 for i, slug in enumerate(sorted(domains))}
    with (OUT / "terms.jsonl").open("w") as f:
        for t in ordered:
            f.write(json.dumps(t, ensure_ascii=False) + "\n")

    digest = hashlib.sha256((OUT / "terms.jsonl").read_bytes()).hexdigest()[:12]

    stmts = [
        "DELETE FROM translations;",
        "DELETE FROM terms;",
        "DELETE FROM sources;",
        "DELETE FROM domains;",
    ]
    stmts += inserts(
        "domains",
        ["id", "slug", "name_en", "name_hi", "field"],
        [(domain_ids[s], s, d["name_en"], d["name_hi"], fields.get(s, "humanities")) for s, d in sorted(domains.items())],
    )
    stmts += inserts(
        "sources",
        ["id", "slug", "title", "url", "publisher", "lang_pair", "scan_url", "noisy"],
        [
            (
                source_ids[g["id"]],
                g["id"],
                g["title"],
                item_url(sources, g),
                sources["publisher"],
                g["lang_pair"],
                scan_url(sources, g),
                1 if g.get("strict") else 0,
            )
            for g in live
        ],
    )
    term_rows, tr_rows = [], []
    known = previous_ids()
    next_id = max(known.values(), default=0) + 1
    for t in ordered:
        i = known.get((t["en_norm"], t["domain"]))
        if i is None:
            i, next_id = next_id, next_id + 1
        term_rows.append((i, t["en"], t["en_norm"], prefix2(t["en_norm"]), domain_ids[t["domain"]]))
        for x in t["tr"]:
            hkey = hi_key(norm_hi(x["text"])) if x["lang"] == "hi" else ""
            tr_rows.append((i, x["lang"], x["text"], source_ids[x["source"]], x["page"], x["leaf"], hkey or None))
    stmts += inserts("terms", ["id", "en", "en_norm", "prefix2", "domain_id"], term_rows, by_id=True)
    stmts += inserts("translations", ["term_id", "lang_code", "text", "source_id", "page", "leaf", "hkey"], tr_rows, by_id=True)
    # Earlier seeds to look for moved terms in: the last one, plus any given on the command line
    # (e.g. one from git history).
    bases = [p.read_text() for p in [DATA / "seed.sql", *map(Path, sys.argv[1:])] if p.exists()]
    moved = find_moved(bases, term_rows, tr_rows, {i: s for s, i in domain_ids.items()})
    stmts.insert(0, "DELETE FROM moved;")
    stmts += inserts("moved", ["old_id", "new_id"], sorted(moved.items()), by_id=True)
    stmts.append(f"INSERT OR REPLACE INTO meta (key, value) VALUES ('dataVersion', {q(digest)});")

    DATA.mkdir(exist_ok=True)
    (DATA / "seed.sql").write_text("\n".join(stmts) + "\n")
    print(f"mended {sum(hi_fix.changed.values())} broken Hindi words ({len(hi_fix.changed)} distinct)")
    print(f"{len(term_rows)} terms, {len(tr_rows)} translations, {len(moved)} moved, {len(domains)} domains → data/seed.sql (v {digest})")


if __name__ == "__main__":
    main()
