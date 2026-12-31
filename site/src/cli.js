import { rmSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildLanding } from "./landing.js";
import { baseUrlFor, parseArgs } from "./config.js";

const FIRST_USER_ARGUMENT = 2;
const DATE_LENGTH = 10;
const SITE_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const FONT_PATH = resolve(SITE_ROOT, "assets", "Inter-Variable.ttf");
const ASSETS_DIR = resolve(SITE_ROOT, "assets");

const options = parseArgs(globalThis.process.argv.slice(FIRST_USER_ARGUMENT));
const outDir = resolve(options.out);
rmSync(outDir, { recursive: true, force: true });

buildLanding({
  landingDir: resolve(SITE_ROOT, "landing"),
  assetsDir: ASSETS_DIR,
  fontPath: FONT_PATH,
  outDir,
  baseUrl: baseUrlFor(options.repo),
  date: new Date().toISOString().slice(0, DATE_LENGTH),
});

console.log(`Built the landing page into ${outDir}`);
