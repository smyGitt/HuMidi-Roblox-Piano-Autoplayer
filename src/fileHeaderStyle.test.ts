import { describe, expect, it } from "vitest";
import { appCss, ruleBody } from "./test/appCss";

const GLASS_TOKENS = [
  "--glass-blur",
  "--glass-backdrop-blur",
  "--glass-saturation",
  "--glass-scale",
  "--glass-angle",
  "--glass-highlight",
  "--glass-highlight-strength",
  "--glass-tint-strength",
];

describe("header glass band", () => {
  it("defines every glass value as a token in :root", () => {
    const root = appCss.slice(0, appCss.indexOf("\n}"));
    for (const token of GLASS_TOKENS) expect(root).toContain(`${token}:`);
  });

  it("gives the host its own stacking context so the band stays behind the header and tab row", () => {
    const body = ruleBody(".glass-host");
    expect(body).toMatch(/position:\s*relative/);
    expect(body).toMatch(/isolation:\s*isolate/);
  });

  it("pins the band to the top of the host, clipped, behind everything and untouchable", () => {
    const body = ruleBody(".header-glass");
    expect(body).toMatch(/position:\s*absolute/);
    expect(body).toMatch(/top:\s*0/);
    expect(body).toMatch(/left:\s*0/);
    expect(body).toMatch(/right:\s*0/);
    expect(body).toMatch(/overflow:\s*hidden/);
    expect(body).toMatch(/z-index:\s*var\(--z-behind\)/);
    expect(body).toMatch(/pointer-events:\s*none/);
  });

  it("blurs and enlarges the cover image so the blur edges stay hidden", () => {
    const body = ruleBody(".header-glass__cover");
    expect(body).toMatch(/position:\s*absolute/);
    expect(body).toMatch(/inset:\s*0/);
    expect(body).toMatch(/filter:\s*blur\(var\(--glass-blur\)\)\s*saturate\(var\(--glass-saturation\)\)/);
    expect(body).toMatch(/transform:\s*scale\(var\(--glass-scale\)\)/);
    expect(body).toMatch(/background-size:\s*cover/);
  });

  it("frosts the glass with a backdrop blur, and a diagonal highlight, with no bottom border", () => {
    const body = ruleBody(".header-glass__glass");
    expect(body).toMatch(/position:\s*absolute/);
    expect(body).toMatch(/inset:\s*0/);
    expect(body).toMatch(/backdrop-filter:\s*blur\(var\(--glass-backdrop-blur\)\)/);
    expect(body).toMatch(/linear-gradient\(\s*var\(--glass-angle\)/);
    expect(body).toContain("var(--glass-highlight)");
    expect(body).not.toMatch(/border/);
  });

  it("lets the band show through the file header and the tab row instead of their solid backgrounds", () => {
    expect(ruleBody(".file-header--cover")).toMatch(/background:\s*transparent/);
    const tabs = ruleBody(".glass-host--cover .tab-page__header");
    expect(tabs).toMatch(/background:\s*transparent/);
    expect(tabs).toMatch(/border-bottom-color:\s*transparent/);
  });
});

describe("file header tile", () => {
  it("is a borderless button whose image fills it", () => {
    const tile = ruleBody(".file-header__tile");
    expect(tile).not.toMatch(/border:/);
    expect(tile).not.toMatch(/padding:/);
    expect(tile).toMatch(/overflow:\s*hidden/);
    expect(tile).toMatch(/cursor:\s*pointer/);
    const image = ruleBody(".file-header__image");
    expect(image).toMatch(/width:\s*100%/);
    expect(image).toMatch(/height:\s*100%/);
    expect(image).toMatch(/object-fit:\s*cover/);
  });

  it("stops looking clickable when it cannot be used", () => {
    expect(ruleBody(".file-header__tile:disabled")).toMatch(/cursor:\s*default/);
  });
});

describe("file header button group", () => {
  it("lays the buttons out in a row that does not shrink, tighter than the header's own gap", () => {
    const body = ruleBody(".file-header__actions");
    expect(body).toMatch(/display:\s*flex/);
    expect(body).toMatch(/align-items:\s*center/);
    expect(body).toMatch(/flex:\s*none/);
    expect(body).toMatch(/gap:\s*0;/);
    expect(ruleBody(".file-header")).toMatch(/gap:\s*var\(--space-2\)/);
  });

  it("gets its round, glowing buttons from the shared glow preset, with no copy of the rule of its own", () => {
    expect(() => ruleBody(".file-header__actions .btn")).toThrow();
    expect(() => ruleBody(".file-header__actions .btn--icon:hover:not(:disabled)")).toThrow();
  });

  it("encases the buttons in a rounded shell in the existing darker background colour", () => {
    const root = appCss.slice(0, appCss.indexOf("\n}"));
    expect(root).toMatch(/--radius-shell:\s*10px;/);
    const body = ruleBody(".file-header__actions");
    expect(body).toMatch(/background:\s*var\(--bg_primary\)/);
    expect(body).toMatch(/border-radius:\s*var\(--radius-shell\)/);
    expect(body).toMatch(/overflow:\s*hidden/);
  });
});
