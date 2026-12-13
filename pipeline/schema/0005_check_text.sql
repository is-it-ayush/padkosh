-- "Check my text": one-word English headwords by how they sound (englishSoundKey and
-- soundSkeleton in packages/shared/src/roman.ts), to spot English spelled out in Hindi.
-- Filled by scripts/build-db.mjs.
CREATE TABLE ekeys (
  skel TEXT NOT NULL,
  k TEXT NOT NULL,
  term_id INTEGER NOT NULL,
  PRIMARY KEY (skel, term_id)
) WITHOUT ROWID;

-- Readings that may be wrong, set by scripts/build-db.mjs. The text is never changed: the term
-- page says "may be misread" and links the scan, and these rank after clean readings.
--   letters: Latin letters or digits inside the Hindi (OCR debris such as "Ph)")
--   longer:  a known equivalent of the same word with more in front ("armature" + प्रतिक्रिया),
--            so probably a longer headword whose first word was lost, or two terms run together
ALTER TABLE translations ADD COLUMN doubt TEXT;
