import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildSite } from "../src/build.js";

function fixture() {
  const wiki = mkdtempSync(join(tmpdir(), "humidi-wiki-"));
  writeFileSync(join(wiki, "Home.md"), "# HuMidi wiki\n\nSee [Saves](Saves).\n");
  writeFileSync(join(wiki, "Saves.md"), "# Saves\n\n## Loading\n\nPick a save.\n");
  writeFileSync(join(wiki, "_Sidebar.md"), "**[Home](Home)**\n\n- [Saves](Saves)\n");
  const assets = mkdtempSync(join(tmpdir(), "humidi-assets-"));
  writeFileSync(join(assets, "style.css"), "body{}");
  writeFileSync(join(assets, "tokens.css"), ":root{}");
  writeFileSync(join(assets, "search.js"), "export {}");
  writeFileSync(join(assets, "searchRank.js"), "export {}");
  const font = join(assets, "font.ttf");
  writeFileSync(font, "font");
  const out = mkdtempSync(join(tmpdir(), "humidi-out-"));
  return { wiki, assets, font, out };
}

const SITE = { name: "HuMidi", repoUrl: "https://github.com/o/r", wikiUrl: "https://github.com/o/r/wiki", homeUrl: "../index.html" };

test("buildSite writes a page per wiki page, the index, the search index and assets", () => {
  const { wiki, assets, font, out } = fixture();
  const result = buildSite({ wikiDir: wiki, assetsDir: assets, fontPath: font, outDir: out, site: SITE });
  assert.equal(result.pages, 2);
  assert.deepEqual(result.hrefs, ["index.html", "Saves.html"]);
  for (const name of ["index.html", "Saves.html", "404.html", "search-index.json", ".nojekyll", "assets/style.css", "assets/tokens.css", "assets/search.js", "assets/searchRank.js", "assets/Inter-Variable.ttf"]) {
    assert.ok(existsSync(join(out, name)), name);
  }
  assert.match(readFileSync(join(out, "index.html"), "utf8"), /href="Saves\.html"/);
});

test("the search index lists the sections of every page", () => {
  const { wiki, assets, font, out } = fixture();
  buildSite({ wikiDir: wiki, assetsDir: assets, fontPath: font, outDir: out, site: SITE });
  const index = JSON.parse(readFileSync(join(out, "search-index.json"), "utf8"));
  assert.ok(index.some((entry) => entry.url === "Saves.html#loading" && entry.text === "Pick a save."));
});

test("the sidebar links come from the wiki sidebar and point at html files", () => {
  const { wiki, assets, font, out } = fixture();
  buildSite({ wikiDir: wiki, assetsDir: assets, fontPath: font, outDir: out, site: SITE });
  assert.match(readFileSync(join(out, "Saves.html"), "utf8"), /<a href="Saves\.html" aria-current="page">Saves<\/a>/);
});

test("without a sidebar file the navigation lists every page", () => {
  const { wiki, assets, font, out } = fixture();
  writeFileSync(join(wiki, "_Sidebar.md"), "");
  buildSite({ wikiDir: wiki, assetsDir: assets, fontPath: font, outDir: out, site: SITE });
  assert.match(readFileSync(join(out, "index.html"), "utf8"), /<a href="Saves\.html">Saves<\/a>/);
});

test("the 404 page sends visitors home", () => {
  const { wiki, assets, font, out } = fixture();
  buildSite({ wikiDir: wiki, assetsDir: assets, fontPath: font, outDir: out, site: SITE });
  assert.match(readFileSync(join(out, "404.html"), "utf8"), /Page not found/);
});
