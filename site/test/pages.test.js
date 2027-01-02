import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadPages, titleOf, readSidebar } from "../src/pages.js";

function makeWiki(files) {
  const dir = mkdtempSync(join(tmpdir(), "humidi-wiki-"));
  for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text);
  return dir;
}

test("titleOf prefers the first level one heading, else the file name with spaces", () => {
  assert.equal(titleOf("Getting-Started", "# Take the tour\n\ntext"), "Take the tour");
  assert.equal(titleOf("Getting-Started", "no heading here"), "Getting Started");
});

test("loadPages reads every page, skips special files, and sorts Home first", () => {
  const dir = makeWiki({
    "Saves.md": "# Saves\n",
    "Home.md": "# HuMidi wiki\n",
    "_Sidebar.md": "**[Home](Home)**",
    "_Footer.md": "footer",
    "notes.txt": "not a page",
  });
  mkdirSync(join(dir, "images"));
  const pages = loadPages(dir);
  assert.deepEqual(pages.map((page) => page.slug), ["Home", "Saves"]);
  assert.equal(pages[0].href, "index.html");
  assert.equal(pages[0].title, "HuMidi wiki");
  assert.equal(pages[1].href, "Saves.html");
});

test("readSidebar returns the sidebar text, or an empty string when there is none", () => {
  assert.equal(readSidebar(makeWiki({ "_Sidebar.md": "hello" })), "hello");
  assert.equal(readSidebar(makeWiki({})), "");
});

test("loadPages fails clearly when the folder holds no pages", () => {
  assert.throws(() => loadPages(makeWiki({})), /no wiki pages/i);
});
