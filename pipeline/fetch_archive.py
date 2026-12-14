"""Download the CSTT glossary OCR files (hOCR with word boxes + page numbers) from the Internet Archive.

Files come straight from the item's own storage server (read from its metadata), gzipped in
transit: archive.org's download redirect often lands on a slow mirror, and hOCR compresses ~10x.

Polite by design: one request at a time, a pause between requests, a local
cache keyed by sha256 in manifest.lock.json, and never re-downloading a file
that is already present and matches its recorded checksum.
"""
from __future__ import annotations

import gzip
import hashlib
import json
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent
RAW = ROOT / "raw"
LOCK = ROOT / "manifest.lock.json"
UA = "PadkoshPipeline/0.1 (one-time archival fetch; open-source glossary project)"
DELAY_S = 4.0


def sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 16), b""):
            h.update(chunk)
    return h.hexdigest()


def get(url: str) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept-Encoding": "gzip"})
    for attempt in range(4):
        try:
            with urllib.request.urlopen(req, timeout=120) as r:
                data = r.read()
                return gzip.decompress(data) if r.headers.get("Content-Encoding") == "gzip" else data
        except Exception as e:  # noqa: BLE001
            wait = DELAY_S * (2**attempt)
            print(f"  ! {e} — retrying in {wait:.0f}s", file=sys.stderr)
            time.sleep(wait)
    raise SystemExit(f"giving up on {url}")


def main() -> None:
    sources = json.loads((ROOT / "sources.json").read_text())
    lock = json.loads(LOCK.read_text()) if LOCK.exists() else {}
    RAW.mkdir(exist_ok=True)
    fetched = 0
    only = set(sys.argv[1:])
    names = [
        (g.get("item", sources["item"]), g["base"] + suf)
        for g in sources["glossaries"]
        if (not only or g["id"] in only) and "local" not in g
        for suf in sources["files_per_glossary"]
    ] + [
        # a glossary we OCR ourselves still takes its page numbers from the archive scan
        (g.get("item", sources["item"]), g["pages_base"] + "_page_numbers.json")
        for g in sources["glossaries"]
        if (not only or g["id"] in only) and "pages_base" in g
    ]
    servers: dict[str, str] = {}

    def file_url(item: str, name: str) -> str:
        if item not in servers:
            meta = json.loads(get(f"https://archive.org/metadata/{item}"))
            servers[item] = f"https://{meta['server']}{meta['dir']}" if "server" in meta else f"https://archive.org/download/{item}"
            time.sleep(DELAY_S)
        return f"{servers[item]}/{urllib.parse.quote(name)}"

    for item, name in names:
        dest = RAW / name
        if dest.exists() and lock.get(name, {}).get("sha256") == sha256(dest):
            print(f"= {name} (cached)")
            continue
        if fetched:
            time.sleep(DELAY_S)
        url = f"https://archive.org/download/{item}/{urllib.parse.quote(name)}"
        print(f"↓ {name}", flush=True)
        data = get(file_url(item, name))
        dest.write_bytes(data)
        lock[name] = {"url": url, "sha256": sha256(dest), "bytes": len(data)}
        fetched += 1
    LOCK.write_text(json.dumps(lock, indent=2, ensure_ascii=False) + "\n")
    print(f"done: {fetched} downloaded")


if __name__ == "__main__":
    main()
