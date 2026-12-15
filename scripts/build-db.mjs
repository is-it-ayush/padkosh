// Builds the read-only SQLite file the API reads: pipeline/schema/*.sql, then data/seed.sql.
// Usage: node scripts/build-db.mjs [out]   (default data/padkosh.db)
import { existsSync, readdirSync, readFileSync, renameSync, rmSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { normaliseHi } from "../packages/shared/src/hindi.ts";
import { englishSoundKey, romanKey, romanShard, soundSkeleton } from "../packages/shared/src/roman.ts";

const out = process.argv[2] ?? "data/padkosh.db";
const tmp = `${out}.tmp`;
rmSync(tmp, { force: true });

const db = new DatabaseSync(tmp);
for (const f of readdirSync("pipeline/schema").filter((f) => f.endsWith(".sql")).sort()) {
  db.exec(readFileSync(`pipeline/schema/${f}`, "utf8"));
}
db.exec("BEGIN");
db.exec(readFileSync("data/seed.sql", "utf8"));
// Word index for Hindi word families (see /api/term in server/src/app.ts).
const addRoman = db.prepare("INSERT OR IGNORE INTO rkeys (lang_code, k, term_id) VALUES (?, ?, ?)");
const addWord = db.prepare("INSERT OR IGNORE INTO hwords (lang_code, word, term_id) VALUES (?, ?, ?)");
for (const { lang, text, id } of db.prepare("SELECT lang_code AS lang, text, term_id AS id FROM translations").iterate()) {
  for (const w of new Set(normaliseHi(text).split(" "))) if (w.length >= 3) addWord.run(lang, w, id);
  // Typing in English letters finds a term by any of its words (see /api/rshard).
  for (const w of romanKey(text, lang).split(" ")) {
    const k = romanShard(w);
    if (k) addRoman.run(lang, k, id);
  }
}
// English headwords by sound, for /api/check.
const addSound = db.prepare("INSERT OR IGNORE INTO ekeys (skel, k, term_id) VALUES (?, ?, ?)");
for (const { id, en } of db.prepare("SELECT id, en_norm AS en FROM terms WHERE en_norm NOT LIKE '% %' AND length(en_norm) >= 4").iterate()) {
  const k = englishSoundKey(en);
  const skel = soundSkeleton(k);
  if (skel.length >= 3) addSound.run(skel, k, id);
}
// Two- and three-word headwords by the sound of each word ("operating system"), for phrases.
for (const { id, en } of db.prepare("SELECT id, en_norm AS en FROM terms WHERE en_norm LIKE '% %' AND en_norm NOT LIKE '% % % %'").iterate()) {
  const keys = en.split(" ").map(englishSoundKey);
  const skel = keys.map(soundSkeleton).filter(Boolean).join(" ");
  if (skel.split(" ").length >= 2 && skel.replace(/ /g, "").length >= 5) addSound.run(skel, keys.join(" "), id);
}
// English words of each headword, so related terms need no scan of every headword.
const addEn = db.prepare("INSERT OR IGNORE INTO ewords (word, term_id) VALUES (?, ?)");
for (const { id, en } of db.prepare("SELECT id, en_norm AS en FROM terms").iterate()) {
  for (const w of new Set(en.split(" "))) if (w.length >= 3) addEn.run(w, id);
}
// Readings that may be wrong (see pipeline/schema/0005_check_text.sql). Only flagged, never edited.
db.exec(`UPDATE translations SET doubt = 'letters' WHERE text GLOB '*[A-Za-z0-9]*'`);
// a scan speck inside a Hindi word ("भूभाग'प्रतिरप"); build_sql.py takes them off word edges
db.exec(`UPDATE translations SET doubt = 'letters' WHERE doubt IS NULL AND lang_code = 'hi' AND text GLOB '*[''"“”_!>#$&€|?~ˆ]*'`);
// A spelling no print could hold, left as read when nothing showed the right one (pipeline/hi_fix.py BROKEN).
const VS = "\u093e-\u094c\u0962\u0963";
const broken = new RegExp(
  `[\u0951-\u0954]|\u094d[${VS}\u0901\u0902\u093c]|[\u0905-\u0914][\u094d${VS}]|[${VS}][${VS}]|(?:^|[^\u0900-\u097f])[${VS}\u0901-\u0903\u093c\u094d]`,
);
db.function("broken", { deterministic: true }, (t) => (broken.test(t) ? 1 : 0));
db.exec(`UPDATE translations SET doubt = 'signs' WHERE doubt IS NULL AND lang_code = 'hi' AND broken(text)`);
db.exec(`CREATE TEMP TABLE one AS SELECT tr.id, t.en_norm AS en, tr.text FROM terms t JOIN translations tr ON tr.term_id = t.id WHERE t.en_norm NOT LIKE '% %'`);
db.exec(`CREATE INDEX temp.one_en ON one (en)`);
db.exec(`UPDATE translations SET doubt = 'longer' WHERE doubt IS NULL AND id IN (
  SELECT a.id FROM one a JOIN one b ON b.en = a.en AND b.id <> a.id AND b.text <> a.text AND a.text LIKE '% ' || b.text)`);
// The cleaner volumes' Hindi readings, numbered, so /api/pick is one lookup.
db.exec(`INSERT INTO picks (n, tr_id) SELECT row_number() OVER (ORDER BY tr.id) - 1, tr.id
  FROM translations tr JOIN sources s ON s.id = tr.source_id WHERE s.noisy = 0 AND tr.lang_code = 'hi'`);
db.exec("COMMIT");
db.exec("ANALYZE");
db.exec("VACUUM");
const { n } = db.prepare("SELECT COUNT(*) AS n FROM terms").get();
db.close();

if (existsSync(out)) rmSync(out);
renameSync(tmp, out);
console.log(`${n} terms → ${out}`);
