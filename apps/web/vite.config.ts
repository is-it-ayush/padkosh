import tailwindcss from "@tailwindcss/vite";
import preact from "@preact/preset-vite";
import { execFileSync } from "node:child_process";
import { defineConfig, type Plugin } from "vite";

/** The commit this build came from, for the footer. Vercel sets the sha; git fills in the date. */
function buildInfo() {
  const git = (...args: string[]) => {
    try {
      return execFileSync("git", args, { encoding: "utf8" }).trim();
    } catch {
      return "";
    }
  };
  const sha = process.env.VERCEL_GIT_COMMIT_SHA || git("rev-parse", "HEAD");
  const date = (sha && git("show", "-s", "--format=%cI", sha)) || new Date().toISOString();
  return { sha, date };
}

// Fonts the first screen always uses: Inter (Latin) and Noto Sans Devanagari (the header's पदकोश).
const PRELOAD = [/\/inter-latin-wght-normal-[^/]+\.woff2$/, /\/noto-sans-devanagari-devanagari-wght-normal-[^/]+\.woff2$/];

/** Build only: preload the first-screen fonts and inline the stylesheet, so neither waits on a round trip. */
function firstPaint(): Plugin {
  return {
    name: "padkosh-first-paint",
    apply: "build",
    transformIndexHtml: {
      order: "post",
      handler(html, ctx) {
        const bundle = ctx.bundle ?? {};
        const fonts = Object.keys(bundle).filter((f) => PRELOAD.some((re) => re.test(`/${f}`)));
        const preload = fonts
          .map((f) => `<link rel="preload" href="/${f}" as="font" type="font/woff2" crossorigin />`)
          .join("\n    ");
        let out = html.replace("</title>", `</title>\n    ${preload}`);
        out = out.replace(/<link rel="stylesheet" crossorigin href="\/(assets\/[^"]+\.css)">/, (tag, file: string) => {
          const asset = bundle[file];
          return asset?.type === "asset" ? `<style>${String(asset.source)}</style>` : tag;
        });
        return out;
      },
    },
  };
}

export default defineConfig({
  plugins: [preact(), tailwindcss(), firstPaint()],
  define: { __BUILD__: JSON.stringify(buildInfo()) },
  server: {
    port: 5173,
    proxy: { "/api": "http://localhost:8787" },
  },
});
