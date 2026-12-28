import { describe, expect, it } from "vitest";
import { ruleBody } from "./test/appCss";

describe("left sidebar overflow", () => {
  it("scrolls vertically when its contents do not fit, and never sideways", () => {
    const body = ruleBody(".sidebar");
    expect(body).toMatch(/overflow-y:\s*auto/);
    expect(body).toMatch(/overflow-x:\s*hidden/);
    expect(body).not.toMatch(/overflow:\s*hidden/);
  });

  it("gets the page-drawn scrollbar every element has", () => {
    expect(ruleBody("::-webkit-scrollbar")).toMatch(/width:\s*var\(--scrollbar-width\)/);
    expect(ruleBody(".sidebar")).not.toMatch(/scrollbar-width:\s*(auto|none)/);
  });
});
