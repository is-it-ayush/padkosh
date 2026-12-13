// Runs Lighthouse (mobile) on the main pages of the built site and fails if a score drops below
// the budget. Serves .vercel/output itself, so run `pnpm vercel:output` first.
// Usage: node scripts/lighthouse.mjs   (needs Chrome; set CHROME_PATH if it is not found)
import { spawn, execFile } from "node:child_process";
import { appendFileSync, mkdirSync, readFileSync } from "node:fs";
import { promisify } from "node:util";

const run = promisify(execFile);
const PORT = 8801;
const BASE = `http://127.0.0.1:${PORT}`;
const PAGES = ["/", "/?q=algorithm", "/term/1", "/domains", "/domains/computer-science", "/about"];
// Performance on shared CI machines is noisy, so it gets some room. The rest should stay perfect.
const BUDGET = { performance: 85, accessibility: 100, "best-practices": 100, seo: 100 };
const OUT = ".lighthouse";

const server = spawn(process.execPath, ["scripts/serve-output.mjs", String(PORT)], { stdio: "inherit" });
process.on("exit", () => server.kill());

async function waitForServer() {
  for (let i = 0; i < 50; i++) {
    try {
      if ((await fetch(`${BASE}/api/meta`)).ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error("server did not start");
}

// Lighthouse sometimes fails to record a trace (NO_NAVSTART and similar) on CI; try again.
async function audit(path, n, tries = 3) {
  try {
    return await auditOnce(path, n);
  } catch (e) {
    if (tries <= 1) throw e;
    console.log(path, "lighthouse failed, retrying:", String(e.stderr ?? e.message).trim().split("\n")[0]);
    return audit(path, n, tries - 1);
  }
}

async function auditOnce(path, n) {
  const file = `${OUT}/${n}.json`;
  await run("npx", [
    "-y",
    "lighthouse@13.8.0",
    BASE + path,
    "--quiet",
    "--output=json",
    `--output-path=${file}`,
    "--chrome-flags=--headless=new --no-sandbox",
  ], { maxBuffer: 1 << 26 });
  const { categories } = JSON.parse(readFileSync(file, "utf8"));
  return Object.fromEntries(Object.entries(categories).map(([k, v]) => [k, Math.round(v.score * 100)]));
}

mkdirSync(OUT, { recursive: true });
await waitForServer();
const rows = [];
let failed = false;
for (const [i, path] of PAGES.entries()) {
  let scores = await audit(path, i);
  // One retry when only performance misses: a single slow run on a busy machine is common.
  if (scores.performance < BUDGET.performance) scores = await audit(path, i);
  const misses = Object.entries(BUDGET).filter(([k, min]) => scores[k] < min).map(([k]) => k);
  failed ||= misses.length > 0;
  rows.push([path, ...Object.keys(BUDGET).map((k) => scores[k]), misses.join(", ") || "ok"]);
  console.log(path, JSON.stringify(scores), misses.length ? `below budget: ${misses.join(", ")}` : "ok");
}

if (process.env.GITHUB_STEP_SUMMARY) {
  const head = ["Page", ...Object.keys(BUDGET).map((k) => `${k} (≥${BUDGET[k]})`), "Result"];
  const md = [head, head.map(() => "---"), ...rows].map((r) => `| ${r.join(" | ")} |`).join("\n");
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Lighthouse (mobile)\n\n${md}\n`);
}
process.exit(failed ? 1 : 0);
