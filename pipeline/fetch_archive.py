"""Download the CSTT glossary OCR files (hOCR with word boxes + page numbers) from the Internet Archive.

Polite by design: one request at a time, a pause between requests, a local
cache keyed by sha256 in manifest.lock.json, and never re-downloading a file
that is already present and matches its recorded checksum.
"""
from __future__ import annotations

import hashlib
import json
import sys
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent
RAW = ROOT / "raw"
LOCK = ROOT / "manifest.lock.json"
UA = "ViswakoshPipeline/0.1 (one-time archival fetch; open-source glossary project)"
DELAY_S = 4.0


def sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 16), b""):
            h.update(chunk)
    return h.hexdigest()


def get(url: str) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    for attempt in range(4):
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                return r.read()
        except Exception as e:  # noqa: BLE001
            wait = DELAY_S * (2**attempt)
            print(f"  ! {e} — retrying in {wait:.0f}s", file=sys.stderr)
            time.sleep(wait)
    raise SystemExit(f"giving up on {url}")


def main() -> None:
    sources = json.loads((ROOT / "sources.json").read_text())
    item = sources["item"]
    lock = json.loads(LOCK.read_text()) if LOCK.exists() else {}
    RAW.mkdir(exist_ok=True)
    fetched = 0
    names = [g["base"] + suf for g in sources["glossaries"] for suf in sources["files_per_glossary"]]
    for name in names:
        dest = RAW / name
        if dest.exists() and lock.get(name, {}).get("sha256") == sha256(dest):
            print(f"= {name} (cached)")
            continue
        if fetched:
            time.sleep(DELAY_S)
        url = f"https://archive.org/download/{item}/{name}"
        print(f"↓ {url}")
        data = get(url)
        dest.write_bytes(data)
        lock[name] = {"url": url, "sha256": sha256(dest), "bytes": len(data)}
        fetched += 1
    LOCK.write_text(json.dumps(lock, indent=2, ensure_ascii=False) + "\n")
    print(f"done: {fetched} downloaded")


if __name__ == "__main__":
    main()
