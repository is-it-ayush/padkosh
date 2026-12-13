// Renders scripts/og/og.html to apps/web/public/og.png with headless Chromium.
// CHROME=/path/to/chrome overrides the browser.
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";

const chrome = process.env.CHROME ?? "chromium";
execFileSync(chrome, [
  "--headless=new",
  "--hide-scrollbars",
  "--force-device-scale-factor=1",
  "--window-size=1200,630",
  "--virtual-time-budget=2000",
  `--screenshot=${resolve("apps/web/public/og.png")}`,
  `file://${resolve("scripts/og/og.html")}`,
]);
console.log("wrote apps/web/public/og.png");
