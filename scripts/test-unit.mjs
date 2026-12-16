// Bundles each tests/unit/*.test.ts for Node and runs them with the built-in test runner.
import { build } from "esbuild";
import { readdir, rm } from "node:fs/promises";
import { spawnSync } from "node:child_process";

const outdir = ".cache/unit";
await rm(outdir, { recursive: true, force: true });
const tests = (await readdir("tests/unit")).filter(name => name.endsWith(".test.ts")).map(name => `tests/unit/${name}`);
await build({ entryPoints: tests, outdir, bundle: true, platform: "node", format: "esm", outExtension: { ".js": ".mjs" }, logLevel: "warning" });
const built = (await readdir(outdir)).filter(name => name.endsWith(".mjs")).map(name => `${outdir}/${name}`);
const { status } = spawnSync(process.execPath, ["--test", ...built], { stdio: "inherit" });
process.exit(status ?? 1);
