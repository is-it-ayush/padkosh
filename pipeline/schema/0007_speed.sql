-- Lookups the API would otherwise answer with a full scan. Filled by scripts/build-db.mjs.
-- ewords: each word (3+ letters) of each English headword, for related terms on /api/term.
CREATE TABLE ewords (
  word TEXT NOT NULL,
  term_id INTEGER NOT NULL,
  PRIMARY KEY (word, term_id)
) WITHOUT ROWID;

-- picks: the Hindi readings from the cleaner volumes, numbered from 0, for /api/pick.
CREATE TABLE picks (
  n INTEGER PRIMARY KEY,
  tr_id INTEGER NOT NULL
);
