// Builds the read-only SQLite file the API reads: pipeline/schema/*.sql, then data/seed.sql.
// Usage: node scripts/build-db.mjs [out]   (default data/padkosh.db)
import { existsSync, readdirSync, readFileSync, renameSync, rmSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { normaliseHi } from "../packages/shared/src/hindi.ts";
import { romanKey, romanShard } from "../packages/shared/src/roman.ts";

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
db.exec("COMMIT");
db.exec("ANALYZE");
db.exec("VACUUM");
const { n } = db.prepare("SELECT COUNT(*) AS n FROM terms").get();
db.close();

if (existsSync(out)) rmSync(out);
renameSync(tmp, out);
console.log(`${n} terms → ${out}`);
