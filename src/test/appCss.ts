const files = import.meta.glob<string>(["/src/App.css", "/src/styles/*.css"], {
  query: "?raw",
  import: "default",
  eager: true,
});

/** The stylesheet as the browser sees it, with App.css's imports filled in. */
export const appCss: string = files["/src/App.css"]
  .replace(/\r\n/g, "\n")
  .replace(/^@import "\.\/(styles\/[^"]+)";\n/gm, (_line, path: string) => files[`/src/${path}`].replace(/\r\n/g, "\n"));

export function ruleBody(selector: string): string {
  const start = appCss.indexOf(`\n${selector} {`);
  if (start === -1) throw new Error(`no rule for ${selector}`);
  const open = appCss.indexOf("{", start);
  const close = appCss.indexOf("}", open);
  return appCss.slice(open + 1, close);
}
