-- Scan links, noisy-scan flag and Hindi search keys.
ALTER TABLE sources ADD COLUMN scan_url TEXT;           -- archive.org page viewer, "{n}" = leaf
ALTER TABLE sources ADD COLUMN noisy INTEGER NOT NULL DEFAULT 0;
ALTER TABLE translations ADD COLUMN leaf INTEGER;       -- 0-based scan index
ALTER TABLE translations ADD COLUMN hkey TEXT;          -- hiKey(normaliseHi(text)), see packages/shared
CREATE INDEX idx_translations_hkey ON translations(lang_code, hkey);

-- Hindi word → term, for "terms that share a Hindi word". Filled by scripts/build-db.mjs.
CREATE TABLE hwords (
  word TEXT NOT NULL,
  term_id INTEGER NOT NULL,
  lang_code TEXT NOT NULL,
  PRIMARY KEY (lang_code, word, term_id)
) WITHOUT ROWID;
