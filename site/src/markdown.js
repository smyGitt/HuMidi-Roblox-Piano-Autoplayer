import { Marked } from "marked";
import { escapeHtml } from "./escape.js";

const HOME_SLUG = "Home";
const HOME_FILE = "index.html";
const EXTERNAL_LINK = /^[a-z][a-z0-9+.-]*:/i;
const PAGE_LINK = /^([A-Za-z0-9_-]+)(#.*)?$/;

export function slugifyHeading(text) {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, "")
    .trim()
    .replace(/\s+/g, "-");
}

export function pageHref(slug) {
  return slug === HOME_SLUG ? HOME_FILE : `${slug}.html`;
}

function plainText(tokens) {
  return tokens
    .map((token) => (token.tokens ? plainText(token.tokens) : (token.text ?? "")))
    .join("");
}

export function renderMarkdown(source, pageSlugs) {
  const headings = [];
  const seen = new Map();

  function uniqueId(text) {
    const base = slugifyHeading(text);
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    return count === 0 ? base : `${base}-${count}`;
  }

  const marked = new Marked({
    renderer: {
      html(token) {
        return escapeHtml(token.text);
      },
      heading(token) {
        const text = plainText(token.tokens);
        const id = uniqueId(text);
        headings.push({ level: token.depth, text, id });
        return `<h${token.depth} id="${id}">${this.parser.parseInline(token.tokens)}</h${token.depth}>\n`;
      },
      link(token) {
        const inner = this.parser.parseInline(token.tokens);
        const title = token.title ? ` title="${escapeHtml(token.title)}"` : "";
        if (EXTERNAL_LINK.test(token.href)) {
          return `<a href="${escapeHtml(token.href)}"${title} target="_blank" rel="noopener noreferrer">${inner}</a>`;
        }
        const match = PAGE_LINK.exec(token.href);
        const href = match && pageSlugs.has(match[1]) ? `${pageHref(match[1])}${match[2] ?? ""}` : token.href;
        return `<a href="${escapeHtml(href)}"${title}>${inner}</a>`;
      },
      image(token) {
        const title = token.title ? ` title="${escapeHtml(token.title)}"` : "";
        return `<img src="${escapeHtml(token.href)}" alt="${escapeHtml(token.text)}" loading="lazy"${title}>`;
      },
    },
  });

  const html = marked.parse(source);
  return { html, headings };
}
