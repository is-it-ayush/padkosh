// Builds the read-only SQLite file the API reads: pipeline/schema/*.sql, then data/seed.sql.
// Usage: node scripts/build-db.mjs [out]   (default data/padkosh.db)
import { existsSync, readdirSync, readFileSync, renameSync, rmSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";

const out = process.argv[2] ?? "data/padkosh.db";
const tmp = `${out}.tmp`;
rmSync(tmp, { force: true });

const db = new DatabaseSync(tmp);
for (const f of readdirSync("pipeline/schema").filter((f) => f.endsWith(".sql")).sort()) {
  db.exec(readFileSync(`pipeline/schema/${f}`, "utf8"));
}
db.exec("BEGIN");
db.exec(readFileSync("data/seed.sql", "utf8"));
db.exec("COMMIT");
db.exec("ANALYZE");
db.exec("VACUUM");
const { n } = db.prepare("SELECT COUNT(*) AS n FROM terms").get();
db.close();

if (existsSync(out)) rmSync(out);
renameSync(tmp, out);
console.log(`${n} terms → ${out}`);
