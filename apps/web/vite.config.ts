import tailwindcss from "@tailwindcss/vite";
import preact from "@preact/preset-vite";
import { defineConfig, type Plugin } from "vite";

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
  server: {
    port: 5173,
    proxy: { "/api": "http://localhost:8787" },
  },
});
