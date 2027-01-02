import { mkdirSync, writeFileSync, copyFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { renderMarkdown } from "./markdown.js";
import { loadPages, readSidebar } from "./pages.js";
import { buildSearchEntries } from "./searchIndex.js";
import { renderPage } from "./template.js";

const FONT_FILE = "Inter-Variable.ttf";
const ASSET_FILES = ["tokens.css", "style.css", "search.js", "searchRank.js"];
const NOT_FOUND_PAGE = { title: "Page not found", href: "404.html", slug: "NotFound" };
const NOT_FOUND_BODY = '<h1 id="page-not-found">Page not found</h1><p>That page does not exist. Go back to the <a href="index.html">wiki home</a> or use the search box above.</p>';

function fallbackSidebar(pages) {
  return pages.map((page) => `- [${page.title}](${page.slug})`).join("\n");
}

export function buildSite({ wikiDir, assetsDir, fontPath, outDir, site }) {
  const pages = loadPages(wikiDir);
  const slugs = new Set(pages.map((page) => page.slug));
  const sidebarSource = readSidebar(wikiDir).trim() || fallbackSidebar(pages);
  const sidebarHtml = renderMarkdown(sidebarSource, slugs).html;
  const searchEntries = [];

  mkdirSync(join(outDir, "assets"), { recursive: true });

  for (const page of pages) {
    const { html, headings } = renderMarkdown(page.markdown, slugs);
    writeFileSync(join(outDir, page.href), renderPage({ site, page, bodyHtml: html, sidebarHtml, headings }));
    searchEntries.push(...buildSearchEntries(page, html));
  }

  writeFileSync(
    join(outDir, NOT_FOUND_PAGE.href),
    renderPage({ site, page: NOT_FOUND_PAGE, bodyHtml: NOT_FOUND_BODY, sidebarHtml, headings: [] }),
  );
  writeFileSync(join(outDir, "search-index.json"), JSON.stringify(searchEntries));
  writeFileSync(join(outDir, ".nojekyll"), "");
  for (const name of ASSET_FILES) copyFileSync(join(assetsDir, name), join(outDir, "assets", name));
  copyFileSync(fontPath, join(outDir, "assets", FONT_FILE));

  return { pages: pages.length, hrefs: pages.map((page) => page.href), files: readdirSync(outDir).length };
}
