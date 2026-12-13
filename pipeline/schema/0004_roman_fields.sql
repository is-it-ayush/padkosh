-- Each subject's field: science, technology or humanities (pipeline/sources.json "fields").
ALTER TABLE domains ADD COLUMN field TEXT NOT NULL DEFAULT 'humanities';

-- Typing a term in English letters: the first two letters of each word's sound key
-- (romanKey in packages/shared/src/roman.ts). Filled by scripts/build-db.mjs.
CREATE TABLE rkeys (
  lang_code TEXT NOT NULL,
  k TEXT NOT NULL,
  term_id INTEGER NOT NULL,
  PRIMARY KEY (lang_code, k, term_id)
) WITHOUT ROWID;
