import { test } from "node:test";
import assert from "node:assert/strict";
import { sitemapXml } from "../src/sitemap.js";

test("sitemapXml lists each path under the base url with the date", () => {
  const xml = sitemapXml("https://x.github.io/r/", ["", "wiki/Saves.html"], "2026-12-30");
  assert.match(xml, /^<\?xml version="1\.0" encoding="UTF-8"\?>/);
  assert.match(xml, /<loc>https:\/\/x\.github\.io\/r\/<\/loc>/);
  assert.match(xml, /<loc>https:\/\/x\.github\.io\/r\/wiki\/Saves\.html<\/loc>/);
  assert.equal(xml.match(/<lastmod>2026-12-30<\/lastmod>/g).length, 2);
});

test("sitemapXml escapes special characters in paths", () => {
  const xml = sitemapXml("https://x.github.io/r/", ["a&b.html"], "2026-12-30");
  assert.match(xml, /a&amp;b\.html/);
});
