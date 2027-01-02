import { test } from "node:test";
import assert from "node:assert/strict";
import { htmlToText, buildSearchEntries } from "../src/searchIndex.js";

test("htmlToText drops tags and decodes common entities", () => {
  assert.equal(htmlToText("<p>Tom &amp; <b>Jerry</b> &lt;3</p>"), "Tom & Jerry <3");
});

test("buildSearchEntries gives one entry per heading section with its own url", () => {
  const html = '<h1 id="t">Title</h1><p>intro words</p><h2 id="sub">Sub part</h2><p>sub words</p>';
  const entries = buildSearchEntries({ title: "Page", href: "Page.html" }, html);
  assert.deepEqual(entries, [
    { page: "Page", heading: "Title", url: "Page.html#t", text: "intro words" },
    { page: "Page", heading: "Sub part", url: "Page.html#sub", text: "sub words" },
  ]);
});

test("text before the first heading belongs to the page itself", () => {
  const entries = buildSearchEntries({ title: "Page", href: "Page.html" }, "<p>lead</p><h2 id=\"a\">A</h2><p>x</p>");
  assert.deepEqual(entries[0], { page: "Page", heading: "Page", url: "Page.html", text: "lead" });
});

test("sections with no text are still searchable by heading", () => {
  const entries = buildSearchEntries({ title: "P", href: "P.html" }, '<h2 id="a">Only heading</h2>');
  assert.deepEqual(entries, [{ page: "P", heading: "Only heading", url: "P.html#a", text: "" }]);
});
