import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildLanding } from "../src/landing.js";

function fixture() {
  const landing = mkdtempSync(join(tmpdir(), "humidi-landing-"));
  writeFileSync(join(landing, "index.html"), "<h1>hero</h1>");
  writeFileSync(join(landing, "landing.css"), "body{}");
  writeFileSync(join(landing, "robots.txt"), "User-agent: *");
  mkdirSync(join(landing, "screenshots"));
  writeFileSync(join(landing, "screenshots", "a.jpg"), "img");
  const assets = mkdtempSync(join(tmpdir(), "humidi-assets-"));
  writeFileSync(join(assets, "tokens.css"), ":root{}");
  const font = join(assets, "font.ttf");
  writeFileSync(font, "font");
  const out = mkdtempSync(join(tmpdir(), "humidi-out-"));
  return { landing, assets, font, out };
}

test("buildLanding copies the landing files, nested folders included, to the site root", () => {
  const { landing, assets, font, out } = fixture();
  buildLanding({ landingDir: landing, assetsDir: assets, fontPath: font, outDir: out, baseUrl: "https://x.github.io/r/", wikiPaths: ["Saves.html"], date: "2026-12-30" });
  for (const name of ["index.html", "landing.css", "robots.txt", "screenshots/a.jpg", "assets/tokens.css", "assets/Inter-Variable.ttf", ".nojekyll"]) {
    assert.ok(existsSync(join(out, name)), name);
  }
  assert.equal(readFileSync(join(out, "index.html"), "utf8"), "<h1>hero</h1>");
});

test("buildLanding writes a sitemap with the home page and every wiki page", () => {
  const { landing, assets, font, out } = fixture();
  buildLanding({ landingDir: landing, assetsDir: assets, fontPath: font, outDir: out, baseUrl: "https://x.github.io/r/", wikiPaths: ["Saves.html"], date: "2026-12-30" });
  const xml = readFileSync(join(out, "sitemap.xml"), "utf8");
  assert.match(xml, /<loc>https:\/\/x\.github\.io\/r\/<\/loc>/);
  assert.match(xml, /<loc>https:\/\/x\.github\.io\/r\/wiki\/Saves\.html<\/loc>/);
});
