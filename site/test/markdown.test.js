import { test } from "node:test";
import assert from "node:assert/strict";
import { slugifyHeading, renderMarkdown, pageHref } from "../src/markdown.js";

const SLUGS = new Set(["Home", "Saves", "Settings-Reference"]);

test("slugifyHeading lowercases, drops punctuation and joins words with hyphens", () => {
  assert.equal(slugifyHeading("Things that do NOT work yet"), "things-that-do-not-work-yet");
  assert.equal(slugifyHeading("What's new? (v2)"), "whats-new-v2");
  assert.equal(slugifyHeading("  Padded   gaps "), "padded-gaps");
});

test("pageHref maps Home to index.html and other pages to their own file", () => {
  assert.equal(pageHref("Home"), "index.html");
  assert.equal(pageHref("Saves"), "Saves.html");
});

test("headings get ids and are listed", () => {
  const { html, headings } = renderMarkdown("# Title\n\n## Part one\n\n### Deep dive", SLUGS);
  assert.match(html, /<h2 id="part-one">/);
  assert.deepEqual(headings, [
    { level: 1, text: "Title", id: "title" },
    { level: 2, text: "Part one", id: "part-one" },
    { level: 3, text: "Deep dive", id: "deep-dive" },
  ]);
});

test("duplicate headings get unique ids", () => {
  const { headings } = renderMarkdown("## Same\n\n## Same", SLUGS);
  assert.deepEqual(headings.map((heading) => heading.id), ["same", "same-1"]);
});

test("wiki page links become html links, keeping anchors", () => {
  const { html } = renderMarkdown("[a](Saves) [b](Home) [c](Settings-Reference#midi-section)", SLUGS);
  assert.match(html, /href="Saves\.html"/);
  assert.match(html, /href="index\.html"/);
  assert.match(html, /href="Settings-Reference\.html#midi-section"/);
});

test("external links, in-page anchors and unknown names are left alone", () => {
  const { html } = renderMarkdown("[x](https://example.com/Saves) [y](#top) [z](Missing-Page)", SLUGS);
  assert.match(html, /href="https:\/\/example\.com\/Saves"/);
  assert.match(html, /href="#top"/);
  assert.match(html, /href="Missing-Page"/);
});

test("external links open safely in a new tab, internal ones do not", () => {
  const { html } = renderMarkdown("[x](https://example.com) [y](Saves)", SLUGS);
  assert.match(html, /href="https:\/\/example\.com"[^>]*target="_blank"[^>]*rel="noopener noreferrer"/);
  assert.doesNotMatch(html, /href="Saves\.html"[^>]*target/);
});

test("images stay as given and load lazily", () => {
  const { html } = renderMarkdown("![shot](https://example.com/a.jpg)", SLUGS);
  assert.match(html, /<img src="https:\/\/example\.com\/a\.jpg" alt="shot" loading="lazy"/);
});

test("tables render", () => {
  const { html } = renderMarkdown("| A | B |\n| --- | --- |\n| 1 | 2 |", SLUGS);
  assert.match(html, /<table>/);
  assert.match(html, /<td>2<\/td>/);
});

test("raw html in a page is escaped, not trusted", () => {
  const { html } = renderMarkdown("<script>alert(1)</script>", SLUGS);
  assert.doesNotMatch(html, /<script>/i);
});
