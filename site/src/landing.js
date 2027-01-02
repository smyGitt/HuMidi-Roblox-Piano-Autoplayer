import { mkdirSync, writeFileSync, copyFileSync, cpSync } from "node:fs";
import { join } from "node:path";
import { sitemapXml } from "./sitemap.js";

const FONT_FILE = "Inter-Variable.ttf";
const TOKENS_FILE = "tokens.css";
const WIKI_FOLDER = "wiki";

export function buildLanding({ landingDir, assetsDir, fontPath, outDir, baseUrl, wikiPaths, date }) {
  mkdirSync(join(outDir, "assets"), { recursive: true });
  cpSync(landingDir, outDir, { recursive: true });
  copyFileSync(join(assetsDir, TOKENS_FILE), join(outDir, "assets", TOKENS_FILE));
  copyFileSync(fontPath, join(outDir, "assets", FONT_FILE));
  writeFileSync(join(outDir, ".nojekyll"), "");
  const paths = ["", ...wikiPaths.map((path) => `${WIKI_FOLDER}/${path}`)];
  writeFileSync(join(outDir, "sitemap.xml"), sitemapXml(baseUrl, paths, date));
}
