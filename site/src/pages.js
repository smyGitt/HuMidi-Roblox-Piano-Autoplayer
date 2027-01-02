import { readdirSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { pageHref } from "./markdown.js";

const HOME_SLUG = "Home";
const SIDEBAR_FILE = "_Sidebar.md";
const PAGE_EXTENSION = ".md";
const SPECIAL_PREFIX = "_";
const FIRST_HEADING = /^#\s+(.+?)\s*#*\s*$/m;

export function titleOf(slug, markdown) {
  const match = FIRST_HEADING.exec(markdown);
  return match ? match[1] : slug.replace(/-/g, " ");
}

export function readSidebar(wikiDir) {
  const file = join(wikiDir, SIDEBAR_FILE);
  return existsSync(file) ? readFileSync(file, "utf8") : "";
}

export function loadPages(wikiDir) {
  const pages = readdirSync(wikiDir)
    .filter((name) => name.endsWith(PAGE_EXTENSION) && !name.startsWith(SPECIAL_PREFIX))
    .map((name) => {
      const slug = name.slice(0, -PAGE_EXTENSION.length);
      const markdown = readFileSync(join(wikiDir, name), "utf8");
      return { slug, href: pageHref(slug), title: titleOf(slug, markdown), markdown };
    })
    .sort((a, b) => {
      if (a.slug === HOME_SLUG) return -1;
      if (b.slug === HOME_SLUG) return 1;
      return a.slug.localeCompare(b.slug);
    });
  if (pages.length === 0) throw new Error(`No wiki pages found in ${wikiDir}`);
  return pages;
}
