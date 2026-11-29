import { describe, expect, it } from "vitest";
import { appCss, ruleBody } from "./test/appCss";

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
  it("lays the buttons out in a row that does not shrink, flush with each other", () => {
    const body = ruleBody(".file-header__actions");
    expect(body).toMatch(/display:\s*flex/);
    expect(body).toMatch(/align-items:\s*center/);
    expect(body).toMatch(/flex:\s*none/);
    expect(body).toMatch(/gap:\s*0;/);
  });

  it("gets its round, glowing buttons from the shared glow preset, with no copy of the rule of its own", () => {
    expect(() => ruleBody(".file-header__actions .btn")).toThrow();
    expect(() => ruleBody(".file-header__actions .btn--icon:hover:not(:disabled)")).toThrow();
  });

  it("sits at the rightmost side of the header, full height, always visible and above the frost", () => {
    const body = ruleBody(".file-header__actions");
    expect(body).toMatch(/position:\s*absolute/);
    expect(body).toMatch(/top:\s*0;/);
    expect(body).toMatch(/right:\s*0;/);
    expect(body).toMatch(/height:\s*100%;/);
    expect(body).toMatch(/z-index:\s*var\(--z-raised\)/);
    expect(body).not.toMatch(/opacity/);
    expect(body).not.toMatch(/pointer-events/);
    expect(body).not.toMatch(/transform/);
    expect(body).not.toMatch(/transition/);
  });

  it("keeps its dark panel and the slanted left edge, with no padding: nothing between the slant and the first button, nothing after the last", () => {
    const body = ruleBody(".file-header__actions");
    expect(body).toMatch(/background:\s*var\(--bg_primary\);/);
    expect(body).toMatch(/clip-path:\s*polygon\(\s*var\(--slant-offset\) 0,\s*100% 0,\s*100% 100%,\s*0 100%\s*\)/);
    expect(body).not.toMatch(/padding/);
    expect(body).not.toMatch(/margin/);
    expect(body).toMatch(/right:\s*0;/);
  });

  it("builds the picture's slant offset from the header height and the angle token", () => {
    const root = appCss.slice(0, appCss.indexOf("\n}"));
    expect(root).toMatch(/--slant-offset:\s*calc\(var\(--file-header-height\)\s*\*\s*tan\(var\(--tile-slant\)\)\);/);
  });

  it("has no passive glow and no hover reveal left over", () => {
    const root = appCss.slice(0, appCss.indexOf("\n}"));
    expect(root).not.toContain("--glow-passive-strength");
    expect(() => ruleBody(".file-header__actions::before")).toThrow();
    expect(appCss).not.toMatch(/glass-host:has\([^)]*\)\s+\.file-header__actions/);
  });

  it("leaves the buttons themselves unlit until hovered", () => {
    expect(ruleBody(".btn--subtle")).not.toMatch(/background/);
    expect(ruleBody(".btn--glow:hover:not(:disabled)")).toMatch(/background:\s*var\(--glow\)/);
  });
});

describe("file header tile fills the header height and is square", () => {
  it("gives the header one named height and no vertical padding, so the tile can touch the top and the bottom", () => {
    const root = appCss.slice(0, appCss.indexOf("\n}"));
    expect(root).toMatch(/--file-header-height:\s*var\(--space-6\);/);
    const header = ruleBody(".file-header");
    expect(header).toMatch(/height:\s*var\(--file-header-height\);/);
    expect(header).toMatch(/padding:\s*0\s+var\(--space-3\)\s+0\s+0;/);
  });

  it("makes the tile as tall as the header, with no fixed width of its own", () => {
    const tile = ruleBody(".file-header__tile");
    expect(tile).toMatch(/height:\s*100%;/);
    expect(tile).not.toMatch(/(^|[\s;])width:/);
    expect(tile).toMatch(/flex:\s*none/);
  });

  it("slants the divider 20 degrees to the right, from one named angle token", () => {
    const root = appCss.slice(0, appCss.indexOf("\n}"));
    expect(root).toMatch(/--tile-slant:\s*20deg;/);
    expect(ruleBody(".file-header__tile")).toMatch(
      /clip-path:\s*polygon\(\s*0 0,\s*100% 0,\s*calc\(100% - var\(--slant-offset\)\) 100%,\s*0 100%\s*\)/,
    );
  });

  it("keeps the shortest width of the picture at the old square width: wide enough that the narrow edge is exactly the header height", () => {
    expect(ruleBody(".file-header__tile")).toMatch(/aspect-ratio:\s*calc\(1 \+ tan\(var\(--tile-slant\)\)\);/);
  });
});
