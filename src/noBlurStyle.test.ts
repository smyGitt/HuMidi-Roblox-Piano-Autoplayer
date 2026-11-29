import { describe, expect, it } from "vitest";
import { appCss, ruleBody } from "./test/appCss";

const HEADER_AND_TAB_BAR_SELECTORS = [
  ".file-header",
  ".file-header__tile",
  ".file-header__image",
  ".file-header__actions",
  ".file-header__info",
  ".tab-page__header",
  ".tab-page__tabs",
  ".btn--tab",
  ".btn--tab.btn--active",
];

describe("no blur on the header or the tab bar", () => {
  it("has no blur filter and no backdrop filter in any rule that styles them", () => {
    for (const selector of HEADER_AND_TAB_BAR_SELECTORS) {
      const body = ruleBody(selector);
      expect(body, `${selector} blurs`).not.toMatch(/blur\(/);
      expect(body, `${selector} filters its backdrop`).not.toMatch(/backdrop-filter/);
    }
  });

  it("has no hover frost left: no rule, no layer token, no blur token", () => {
    expect(appCss).not.toContain("header-frost");
    expect(appCss).not.toContain("--z-overlay");
    expect(appCss).not.toContain("--glass-blur");
    expect(appCss).not.toContain("--glass-backdrop-blur");
    expect(appCss).not.toContain("--glass-scale");
    expect(appCss).not.toMatch(/glass-host:has\(/);
  });

  it("keeps the header anchoring its button panel", () => {
    expect(ruleBody(".file-header")).toMatch(/position:\s*relative/);
  });
});
