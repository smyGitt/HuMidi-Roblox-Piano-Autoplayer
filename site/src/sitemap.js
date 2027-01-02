import { escapeHtml } from "./escape.js";

export function sitemapXml(baseUrl, paths, date) {
  const urls = paths
    .map((path) => `  <url>\n    <loc>${escapeHtml(baseUrl + path)}</loc>\n    <lastmod>${date}</lastmod>\n  </url>`)
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}
