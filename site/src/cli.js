import { rmSync } from "node:fs";
import { dirname, resolve, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildSite } from "./build.js";
import { buildLanding } from "./landing.js";
import { baseUrlFor, parseArgs, siteFor } from "./config.js";

const FIRST_USER_ARGUMENT = 2;
const DATE_LENGTH = 10;
const WIKI_FOLDER = "wiki";
const SITE_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const FONT_PATH = resolve(SITE_ROOT, "..", "src", "assets", "fonts", "Inter-Variable.ttf");
const ASSETS_DIR = resolve(SITE_ROOT, "assets");

const options = parseArgs(globalThis.process.argv.slice(FIRST_USER_ARGUMENT));
const outDir = resolve(options.out);
rmSync(outDir, { recursive: true, force: true });

const wiki = buildSite({
  wikiDir: resolve(options.wiki),
  assetsDir: ASSETS_DIR,
  fontPath: FONT_PATH,
  outDir: join(outDir, WIKI_FOLDER),
  site: siteFor(options.repo),
});

buildLanding({
  landingDir: resolve(SITE_ROOT, "landing"),
  assetsDir: ASSETS_DIR,
  fontPath: FONT_PATH,
  outDir,
  baseUrl: baseUrlFor(options.repo),
  wikiPaths: wiki.hrefs,
  date: new Date().toISOString().slice(0, DATE_LENGTH),
});

console.log(`Built the landing page and ${wiki.pages} wiki pages into ${outDir}`);
