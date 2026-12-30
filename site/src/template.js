import { escapeHtml } from "./escape.js";
export { escapeHtml };

const OUTLINE_LEVELS = new Set([2, 3]);
const HOME_SLUG = "Home";

function navigation(sidebarHtml, currentHref) {
  const current = escapeHtml(currentHref);
  return sidebarHtml.replace(
    new RegExp(`<a href="${current.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}">`, "g"),
    `<a href="${current}" aria-current="page">`,
  );
}

function outline(headings) {
  const items = headings.filter((heading) => OUTLINE_LEVELS.has(heading.level));
  if (items.length === 0) return "";
  const rows = items
    .map((heading) => `<li class="level-${heading.level}"><a href="#${escapeHtml(heading.id)}">${escapeHtml(heading.text)}</a></li>`)
    .join("");
  return `<nav class="outline" aria-label="On this page"><h2>On this page</h2><ul>${rows}</ul></nav>`;
}

export function renderPage({ site, page, bodyHtml, sidebarHtml, headings }) {
  const title = page.slug === HOME_SLUG ? escapeHtml(site.name) : `${escapeHtml(page.title)} | ${escapeHtml(site.name)}`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<link rel="stylesheet" href="assets/tokens.css">
<link rel="stylesheet" href="assets/style.css">
</head>
<body>
<header class="topbar">
<a class="brand" href="${escapeHtml(site.homeUrl)}">${escapeHtml(site.name)}</a>
<div class="search">
<input id="search-input" type="search" placeholder="Search the wiki" autocomplete="off" aria-label="Search the wiki">
<ul id="search-results" class="search-results" hidden></ul>
</div>
<a class="repo-link" href="${escapeHtml(site.repoUrl)}">GitHub</a>
</header>
<div class="layout">
<nav class="sidebar" aria-label="Wiki pages">${navigation(sidebarHtml, page.href)}</nav>
<main class="content">
<article>${bodyHtml}</article>
<footer class="page-footer"><a href="${escapeHtml(site.wikiUrl)}">Edit this wiki on GitHub</a></footer>
</main>
${outline(headings)}
</div>
<script type="module" src="assets/search.js"></script>
</body>
</html>
`;
}
