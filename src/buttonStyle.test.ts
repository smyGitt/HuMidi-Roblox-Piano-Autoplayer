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

describe("Button tab variant carries its whole look", () => {
  it("has the top corners, centered label and positioning in the variant itself, with no outline", () => {
    const body = ruleBody(".btn--tab");
    expect(body).toMatch(/border:\s*none/);
    expect(body).toMatch(/border-radius:\s*0/);
    expect(body).toMatch(/background:\s*transparent/);
    expect(body).toMatch(/position:\s*relative/);
    expect(body).toMatch(/text-align:\s*center/);
  });

  it("shows the active tab as an accent underline that extends from the centre, with no fill", () => {
    const body = ruleBody(".btn--tab.btn--active");
    expect(body).toMatch(/background:\s*transparent/);
    expect(ruleBody(".btn--tab::after")).toMatch(/background:\s*var\(--accent\)/);
    expect(ruleBody(".btn--tab::after")).toMatch(/transform-origin:\s*center/);
    expect(ruleBody(".btn--tab.btn--active::after")).toMatch(/scaleX\(1\)/);
  });

  it("no longer needs rules scoped under the tab row", () => {
    expect(hasRule(".tab-page__tabs .btn--tab")).toBe(false);
    expect(hasRule(".tab-page__tabs .btn--tab.btn--active")).toBe(false);
  });
});

describe("Button sizes need no media control overrides", () => {
  it("has no rule scoped to the transport bar controls for buttons or skip icons", () => {
    expect(hasRule(".transport-bar__controls .btn")).toBe(false);
    expect(hasRule(".transport-bar__controls .transport-bar__skip")).toBe(false);
  });

  it("gets the 32px media icons from lg and the 24px skip icons from md", () => {
    expect(ruleBody(".btn--lg")).toMatch(/--icon-size:\s*var\(--space-4\)/);
    expect(ruleBody(".btn--md")).toMatch(/--icon-size:\s*var\(--space-3\)/);
    expect(ruleBody(".btn--icon")).toMatch(/padding:\s*var\(--space-1\)/);
  });
});

describe("Button bare variant lights up when active", () => {
  it("turns the label and icon to the primary text color, which replaces the aria-expanded rule", () => {
    expect(ruleBody(".btn--bare.btn--active")).toMatch(/color:\s*var\(--text_primary\)/);
  });

  it("no longer needs rules scoped under the info tip", () => {
    expect(hasRule(".info-tip .btn")).toBe(false);
    expect(hasRule(".info-tip .btn--icon:hover:not(:disabled)")).toBe(false);
    expect(hasRule('.info-tip .btn[aria-expanded="true"]')).toBe(false);
  });
});

describe("Button indent preset", () => {
  it("narrows the button by the indent and shifts it right by the same amount, after the item variant so it wins", () => {
    const body = ruleBody(".btn--indent");
    expect(body).toMatch(/width:\s*calc\(100%\s*-\s*var\(--space-3\)\)/);
    expect(body).toMatch(/min-width:\s*0/);
    expect(body).toMatch(/margin-left:\s*var\(--space-3\)/);
    expect(appCss.indexOf("\n.btn--indent {")).toBeGreaterThan(appCss.indexOf("\n.btn--item {"));
  });

  it("replaces the rule scoped under the load save dialog group", () => {
    expect(hasRule(".load-save-dialog__group .btn--item")).toBe(false);
  });
});

describe("Button tile preset", () => {
  it("is a square of the shared tile size with its content stacked", () => {
    const body = ruleBody(".btn--tile");
    expect(body).toMatch(/width:\s*var\(--tile-size\)/);
    expect(body).toMatch(/height:\s*var\(--tile-size\)/);
    expect(body).toMatch(/flex-direction:\s*column/);
  });

  it("defines the tile size once in :root and keeps the pedal square on it", () => {
    const root = appCss.slice(0, appCss.indexOf("\n}"));
    expect(root).toMatch(/--tile-size:\s*var\(--space-16\)/);
    expect(root).toMatch(/--pedal-square-size:\s*var\(--tile-size\)/);
  });

  it("replaces the Regenerate button's own class", () => {
    expect(hasRule(".pedal-ai-card__regen")).toBe(false);
  });
});
