import { describe, expect, it } from "vitest";
import { appCss, ruleBody } from "./test/appCss";

function hasRule(selector: string): boolean {
  try {
    ruleBody(selector);
    return true;
  } catch {
    return false;
  }
}

function expectNoOutline(selector: string) {
  const body = ruleBody(selector);
  expect(body, `${selector} has a border`).not.toMatch(
    /(^|[\s;])border(-top|-right|-bottom|-left)?(-width|-style|-color)?\s*:\s*(?!(?:0|none|transparent)\b)\S/,
  );
  expect(body, `${selector} has an outline`).not.toMatch(/(^|[\s;])outline\s*:\s*(?!(?:0|none)\b)\S/);
  expect(body, `${selector} has a ring shadow`).not.toMatch(/box-shadow/);
}

describe("header", () => {
  it("has no outline", () => {
    expectNoOutline(".file-header");
    expectNoOutline(".file-header__tile");
    expectNoOutline(".file-header__actions");
  });
});

describe("tabs", () => {
  it("have no line under the tab row", () => {
    expectNoOutline(".tab-page__header");
  });

  it("have no outline around each tab, and so no overlap trick for the active tab either", () => {
    expectNoOutline(".btn--tab");
    const active = ruleBody(".btn--tab.btn--active");
    expect(active).not.toMatch(/margin-bottom/);
    expect(active).toMatch(/background:\s*transparent/);
  });

});

describe("left sidebar", () => {
  it("has no line on its right edge and is exactly the sidebar width, with the page area starting right after it", () => {
    expectNoOutline(".sidebar");
    expect(ruleBody(".sidebar")).toMatch(/width:\s*var\(--sidebar-list-width\);/);
    expect(ruleBody(".app-page-area")).toMatch(/margin-left:\s*calc\(var\(--sidebar-list-width\) \+ var\(--card-gap\)\);/);
  });
});

describe("transport bar", () => {
  it("has no line along its top edge, and needs no collapsed variant to remove one", () => {
    expectNoOutline(".transport-bar");
    expect(hasRule(".transport-bar--collapsed")).toBe(false);
  });
});

describe("right side panel", () => {
  it("has no line on its left edge, and every width that reserved room for it is the plain handle width", () => {
    expectNoOutline(".side-panel");
    expect(ruleBody(".side-panel")).toMatch(/width:\s*var\(--space-5\);/);
    expect(ruleBody(".side-panel__content")).toMatch(/width:\s*calc\(var\(--space-33\)\s*-\s*var\(--space-5\)\);/);
    expect(ruleBody(".tab-page__page--with-overlay")).toMatch(/margin-right:\s*var\(--space-5\);/);
    expect(ruleBody(".debug-tab__main")).toMatch(/margin-right:\s*var\(--space-5\);/);
  });
});

describe("nothing reserves room for the removed lines", () => {
  it("has no border-width term left in any sidebar, page area or side panel size", () => {
    for (const selector of [
      ".sidebar",
      ".app-page-area",
      ".side-panel",
      ".side-panel__content",
      ".tab-page__page--with-overlay",
      ".debug-tab__main",
    ]) {
      expect(ruleBody(selector), selector).not.toContain("--border-width");
    }
  });
});

const DRAWN_INSTRUMENT = new Set([
  ".piano-keyboard__key",
  ".piano-keyboard__key--white",
  ".folders-view",
  ".translator-tab__group",
]);
// Deliberate single lines of the newer design: an error state, row dividers and a notice underline.
const ALLOWED_LINES = [
  '.field[aria-invalid="true"]',
  ".track-selection__table tbody tr + tr td",
  ".accessibility-notice",
  ".save-list-header",
];
const NOT_A_LINE = /^border-(radius|collapse|spacing|image)/;

function everyRule(): { selector: string; body: string }[] {
  const rules: { selector: string; body: string }[] = [];
  const pattern = /(^|\n)([^{}\n@][^{}]*)\{([^{}]*)\}/g;
  for (const match of appCss.matchAll(pattern)) {
    rules.push({ selector: match[2].trim(), body: match[3] });
  }
  return rules;
}

describe("no outlines anywhere", () => {
  it("has no border line in any rule, except the piano keyboard's drawn key edges and a few deliberate dividers", () => {
    const offenders: string[] = [];
    for (const { selector, body } of everyRule()) {
      if (DRAWN_INSTRUMENT.has(selector)) continue;
      if (ALLOWED_LINES.some((allowed) => selector.endsWith(allowed))) continue;
      for (const declaration of body.split(";")) {
        const [property, ...rest] = declaration.split(":");
        const name = property.trim();
        const value = rest.join(":").trim();
        if (!name.startsWith("border") || NOT_A_LINE.test(name)) continue;
        if (/^(0|none|transparent)\b/.test(value) || value === "") continue;
        offenders.push(`${selector} { ${name}: ${value} }`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it("has no outline line in any rule", () => {
    const offenders = everyRule()
      .filter(({ body }) => /(^|[\s;])outline\s*:\s*(?!(?:0|none)\b)\S/.test(body))
      .map(({ selector }) => selector);
    expect(offenders).toEqual([]);
  });

  it("keeps default and accent buttons findable with a fill instead of a line", () => {
    expect(ruleBody(".btn--default")).toMatch(/background:\s*var\(--bg_input\)/);
    expect(ruleBody(".btn--accent")).toMatch(/background:\s*var\(--accent\)/);
    expect(ruleBody(".btn--accent")).toMatch(/color:\s*var\(--accent_contrast\)/);
    expect(ruleBody(".btn--accent")).not.toMatch(/border/);
    expect(ruleBody(".btn--accent:disabled")).not.toMatch(/border/);
  });
});
