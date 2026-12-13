"""Build the read-only SQLite database the API ships with.

Applies schema/*.sql, then out/seed.sql, and writes out/padkosh.db.
"""
from __future__ import annotations

import sqlite3
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
OUT = ROOT / "out"


def main() -> None:
    seed = OUT / "seed.sql"
    if not seed.exists():
        sys.exit("missing out/seed.sql; run build_sql.py first")
    tmp = OUT / "padkosh.db.tmp"
    tmp.unlink(missing_ok=True)
    con = sqlite3.connect(tmp)
    for f in sorted((ROOT / "schema").glob("*.sql")):
        con.executescript(f.read_text())
    con.executescript(seed.read_text())
    con.commit()
    con.execute("ANALYZE")
    con.execute("VACUUM")
    terms = con.execute("SELECT COUNT(*) FROM terms").fetchone()[0]
    con.close()
    tmp.replace(OUT / "padkosh.db")
    print(f"{terms} terms → out/padkosh.db ({(OUT / 'padkosh.db').stat().st_size // 1024} KB)")


if __name__ == "__main__":
    main()
