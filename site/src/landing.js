import { mkdirSync, writeFileSync, copyFileSync, cpSync } from "node:fs";
import { join } from "node:path";
import { sitemapXml } from "./sitemap.js";

const FONT_FILE = "Inter-Variable.ttf";
const TOKENS_FILE = "tokens.css";

export function buildLanding({ landingDir, assetsDir, fontPath, outDir, baseUrl, date }) {
  mkdirSync(join(outDir, "assets"), { recursive: true });
  cpSync(landingDir, outDir, { recursive: true });
  copyFileSync(join(assetsDir, TOKENS_FILE), join(outDir, "assets", TOKENS_FILE));
  copyFileSync(fontPath, join(outDir, "assets", FONT_FILE));
  writeFileSync(join(outDir, ".nojekyll"), "");
  writeFileSync(join(outDir, "sitemap.xml"), sitemapXml(baseUrl, [""], date));
}
