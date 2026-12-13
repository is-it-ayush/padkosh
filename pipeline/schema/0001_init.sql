-- Padkosh schema (SQLite)
CREATE TABLE languages (
  code        TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  native_name TEXT NOT NULL,
  script      TEXT NOT NULL,
  sort        INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE domains (
  id      INTEGER PRIMARY KEY,
  slug    TEXT NOT NULL UNIQUE,
  name_en TEXT NOT NULL,
  name_hi TEXT NOT NULL
);

CREATE TABLE sources (
  id        INTEGER PRIMARY KEY,
  slug      TEXT NOT NULL UNIQUE,
  title     TEXT NOT NULL,
  url       TEXT NOT NULL,
  publisher TEXT NOT NULL,
  lang_pair TEXT NOT NULL
);

CREATE TABLE terms (
  id        INTEGER PRIMARY KEY,
  en        TEXT NOT NULL,
  en_norm   TEXT NOT NULL,
  prefix2   TEXT NOT NULL,
  domain_id INTEGER NOT NULL REFERENCES domains(id),
  UNIQUE (en_norm, domain_id)
);
CREATE INDEX idx_terms_prefix2 ON terms(prefix2);
CREATE INDEX idx_terms_domain ON terms(domain_id);

CREATE TABLE translations (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  term_id   INTEGER NOT NULL REFERENCES terms(id),
  lang_code TEXT NOT NULL REFERENCES languages(code),
  text      TEXT NOT NULL,
  source_id INTEGER NOT NULL REFERENCES sources(id),
  page      TEXT
);
CREATE INDEX idx_translations_lang_term ON translations(lang_code, term_id);

CREATE TABLE meta (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
