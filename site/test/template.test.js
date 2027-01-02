import { test } from "node:test";
import assert from "node:assert/strict";
import { renderPage, escapeHtml } from "../src/template.js";

const BASE = {
  site: { name: "HuMidi", repoUrl: "https://github.com/o/r", wikiUrl: "https://github.com/o/r/wiki", homeUrl: "../index.html" },
  page: { title: "Saves", href: "Saves.html", slug: "Saves" },
  bodyHtml: "<p>body</p>",
  sidebarHtml: '<ul><li><a href="Saves.html">Saves</a></li><li><a href="Hotkeys.html">Hotkeys</a></li></ul>',
  headings: [{ level: 2, text: "Loading", id: "loading" }, { level: 3, text: "Deep", id: "deep" }, { level: 1, text: "Top", id: "top" }],
};

test("escapeHtml escapes the five special characters", () => {
  assert.equal(escapeHtml(`<a href="x">'&'</a>`), "&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;");
});

test("renderPage is a complete document with the title, body and stylesheet", () => {
  const html = renderPage(BASE);
  assert.match(html, /^<!doctype html>/i);
  assert.match(html, /<title>Saves \| HuMidi<\/title>/);
  assert.match(html, /<p>body<\/p>/);
  assert.match(html, /href="assets\/tokens\.css"/);
  assert.match(html, /href="assets\/style\.css"/);
  assert.match(html, /<html lang="en">/);
});

test("the home page title is just the site name", () => {
  const html = renderPage({ ...BASE, page: { title: "HuMidi wiki", href: "index.html", slug: "Home" } });
  assert.match(html, /<title>HuMidi<\/title>/);
});

test("the current page is marked in the navigation, others are not", () => {
  const html = renderPage(BASE);
  assert.match(html, /<a href="Saves\.html" aria-current="page">Saves<\/a>/);
  assert.match(html, /<a href="Hotkeys\.html">Hotkeys<\/a>/);
});

test("the on-this-page list holds only levels two and three", () => {
  const html = renderPage(BASE);
  assert.match(html, /<a href="#loading">Loading<\/a>/);
  assert.match(html, /<a href="#deep">Deep<\/a>/);
  assert.doesNotMatch(html, /href="#top"/);
});

test("a page with no sub headings has no on-this-page block", () => {
  const html = renderPage({ ...BASE, headings: [] });
  assert.doesNotMatch(html, /On this page/);
});

test("the page title is escaped", () => {
  const html = renderPage({ ...BASE, page: { title: "<b>x</b>", href: "X.html", slug: "X" } });
  assert.match(html, /<title>&lt;b&gt;x&lt;\/b&gt; \| HuMidi<\/title>/);
});

test("the header links to the repository and the search box is present", () => {
  const html = renderPage(BASE);
  assert.match(html, /href="https:\/\/github\.com\/o\/r"/);
  assert.match(html, /id="search-input"/);
  assert.match(html, /type="module" src="assets\/search\.js"/);
});

test("the brand links to the landing page", () => {
  const html = renderPage(BASE);
  assert.match(html, /<a class="brand" href="\.\.\/index\.html">HuMidi<\/a>/);
});
