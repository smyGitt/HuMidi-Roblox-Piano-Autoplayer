import { describe, expect, it } from "vitest";
import { appCss, ruleBody } from "./test/appCss";

describe("sidebar song list overflow", () => {
  it("keeps the sidebar itself fixed so only the song list scrolls", () => {
    expect(ruleBody(".sidebar")).toMatch(/overflow:\s*hidden/);
  });

  it("scrolls vertically when its contents do not fit, and never sideways", () => {
    const body = ruleBody(".sidebar__songs");
    expect(body).toMatch(/overflow-y:\s*scroll/);
    expect(body).toMatch(/overflow-x:\s*hidden/);
    expect(body).not.toMatch(/overflow:\s*hidden/);
  });

  it("hides the native scrollbar and draws its own thin thumb over the rows, with no track", () => {
    expect(ruleBody(".sidebar__songs")).toMatch(/scrollbar-width:\s*none/);
    expect(appCss).toMatch(/\.sidebar__songs::-webkit-scrollbar\s*\{\s*display:\s*none;/);
    expect(ruleBody(".sidebar__thumb")).toMatch(/position:\s*absolute/);
  });
});
