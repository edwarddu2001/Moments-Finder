// Builds the unpacked extension into dist/. Load dist/ in chrome://extensions.
import { build } from "esbuild";
import { copyFile, mkdir, rm } from "node:fs/promises";

const outdir = "dist";
await rm(outdir, { recursive: true, force: true });
await mkdir(outdir, { recursive: true });

const common = {
  bundle: true,
  outdir,
  target: "chrome120",
  charset: "utf8",
  legalComments: "none",
  loader: { ".css": "text" },
  logLevel: "warning",
};

await Promise.all([
  // The service worker is an ES module.
  build({ ...common, format: "esm", entryPoints: { background: "src/background/index.ts" } }),
  // Content scripts and the options page are self-contained, so nothing leaks into the page.
  build({
    ...common,
    format: "iife",
    entryPoints: { content: "src/content/index.ts", bridge: "src/page/bridge.ts", options: "src/options/options.ts" },
  }),
]);
await copyFile("src/manifest.json", `${outdir}/manifest.json`);
await copyFile("src/options/options.html", `${outdir}/options.html`);
console.log("Built dist/");
