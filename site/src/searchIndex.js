const ENTITIES = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'" };
const SECTION_SPLIT = /(?=<h[1-6] id=)/;
const SECTION_HEAD = /^<h[1-6] id="([^"]*)">([\s\S]*?)<\/h[1-6]>/;

export function htmlToText(html) {
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/&(amp|lt|gt|quot|#39);/g, (entity) => ENTITIES[entity])
    .replace(/\s+/g, " ")
    .trim();
}

export function buildSearchEntries(page, html) {
  const entries = [];
  for (const chunk of html.split(SECTION_SPLIT)) {
    const head = SECTION_HEAD.exec(chunk);
    if (head) {
      const rest = chunk.slice(head[0].length);
      entries.push({ page: page.title, heading: htmlToText(head[2]), url: `${page.href}#${head[1]}`, text: htmlToText(rest) });
    } else {
      const text = htmlToText(chunk);
      if (text) entries.push({ page: page.title, heading: page.title, url: page.href, text });
    }
  }
  return entries;
}
