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

  it("has no panel of its own, so it shows the header's own background, with a straight left edge and no margin", () => {
    const body = ruleBody(".file-header__actions");
    expect(body).not.toMatch(/background/);
    expect(body).not.toMatch(/clip-path/);
    expect(body).not.toMatch(/margin/);
    expect(body).toMatch(/right:\s*0;/);
  });

  it("has no passive glow and no hover reveal left over", () => {
    const root = appCss.slice(0, appCss.indexOf("\n}"));
    expect(root).not.toContain("--glow-passive-strength");
    expect(() => ruleBody(".file-header__actions::before")).toThrow();
    expect(appCss).not.toMatch(/glass-host:has\([^)]*\)\s+\.file-header__actions/);
  });

  it("leaves the buttons themselves unlit until hovered", () => {
    expect(ruleBody(".btn--subtle")).not.toMatch(/background/);
    expect(() => ruleBody(".btn--glow:hover:not(:disabled)")).toThrow(); // no glowing background on hover
  });
});

describe("file header tile fills the header height and is square", () => {
  it("gives the header one named height and no vertical padding, so the tile can touch the top and the bottom", () => {
    const root = appCss.slice(0, appCss.indexOf("\n}"));
    expect(root).toMatch(/--file-header-height:\s*var\(--space-7\);/);
    const header = ruleBody(".file-header");
    expect(header).toMatch(/height:\s*var\(--file-header-height\);/);
    expect(header).toMatch(/padding:\s*0;/);
  });

  it("spaces the tile, the name and the button group evenly now that no slant needs room: one small gap, same padding on both sides of the group", () => {
    expect(ruleBody(".file-header")).toMatch(/gap:\s*var\(--space-1\);/);
    const actions = ruleBody(".file-header__actions");
    expect(actions).toMatch(/padding:\s*0 var\(--space-1\);/);
    expect(actions).not.toMatch(/padding-left|padding-right/);
  });

  it("makes the tile as tall as the header, with no fixed width of its own", () => {
    const tile = ruleBody(".file-header__tile");
    expect(tile).toMatch(/height:\s*100%;/);
    expect(tile).not.toMatch(/(^|[\s;])width:/);
    expect(tile).toMatch(/flex:\s*none/);
  });

  it("has no diagonal edge anywhere in the header: the picture is a plain square and no slant tokens remain", () => {
    const root = appCss.slice(0, appCss.indexOf("\n}"));
    expect(root).not.toContain("--tile-slant");
    expect(root).not.toContain("--slant-offset");
    expect(appCss).not.toMatch(/slant/);
    const tile = ruleBody(".file-header__tile");
    expect(tile).not.toMatch(/clip-path/);
    expect(tile).toMatch(/aspect-ratio:\s*1;/);
  });
});

describe("file header loaded parts drop-down", () => {
  it("hangs under the header across its full width, above the page, on the surface color", () => {
    const body = ruleBody(".file-header__dropdown");
    expect(body).toMatch(/position:\s*absolute/);
    expect(body).toMatch(/top:\s*100%/);
    expect(body).toMatch(/left:\s*0;/);
    expect(body).toMatch(/right:\s*0;/);
    expect(body).toMatch(/z-index:\s*var\(--z-sidebar\)/);
    expect(body).toMatch(/background:\s*var\(--bg_surface\)/);
    expect(body).not.toMatch(/(^|[\s;])width:/);
    expect(body).not.toMatch(/border/);
  });

  it("scrolls the parts sideways with no scrollbar, between two arrow buttons", () => {
    const cards = ruleBody(".loaded-parts__cards");
    expect(cards).toMatch(/flex-direction:\s*row/);
    expect(cards).toMatch(/overflow-x:\s*auto/);
    expect(cards).toMatch(/scrollbar-width:\s*none/);
    expect(cards).toMatch(/flex:\s*1/);
    expect(appCss).toMatch(/\.loaded-parts__cards::-webkit-scrollbar\s*\{\s*display:\s*none;/);
    expect(ruleBody(".loaded-parts__strip")).toMatch(/display:\s*flex/);
  });

  it("has no name toggle, caret or highlight left: the name is plain text and only the button opens the parts", () => {
    expect(appCss).not.toMatch(/file-header__toggle/);
    expect(appCss).not.toMatch(/file-header__caret/);
    expect(appCss).not.toContain("--rotate-flip");
  });

  it("makes the Show parts button a 10px rounded button from the shared radius token", () => {
    const root = appCss.slice(0, appCss.indexOf("\n}"));
    expect(root).toMatch(/--radius-folders:\s*10px;/);
    expect(ruleBody(".file-header__parts-button")).toMatch(/border-radius:\s*var\(--radius-folders\);/);
    expect(ruleBody(".file-header__dropdown")).not.toMatch(/align-items/);
  });

  it("lays the loaded parts out as a plain column with no hover sidebar leftovers", () => {
    expect(ruleBody(".loaded-parts")).toMatch(/flex-direction:\s*column/);
    expect(ruleBody(".loaded-parts__head")).toMatch(/justify-content:\s*space-between/);
    expect(appCss).not.toMatch(/\.loaded-parts__pedal/);
  });
});

describe("file header button row", () => {
  it("is taller than the compact header, from one named height, so the tile grows with it", () => {
    const root = appCss.slice(0, appCss.indexOf("\n}"));
    expect(root).toMatch(/--file-header-expanded-height:\s*var\(--space-10\);/);
    expect(ruleBody(".file-header--expandable")).toMatch(/height:\s*var\(--file-header-expanded-height\);/);
    expect(ruleBody(".file-header")).toMatch(/height:\s*var\(--file-header-height\);/);
  });

  it("stacks the name block over the button row, centered vertically, taking the free width", () => {
    const main = ruleBody(".file-header__main");
    expect(main).toMatch(/display:\s*flex/);
    expect(main).toMatch(/flex-direction:\s*column/);
    expect(main).toMatch(/justify-content:\s*center/);
    expect(main).toMatch(/flex:\s*1/);
    expect(main).toMatch(/min-width:\s*0/);
  });

  it("lays the buttons out in a flex row with one small gap", () => {
    const row = ruleBody(".file-header__buttons");
    expect(row).toMatch(/display:\s*flex/);
    expect(row).toMatch(/gap:\s*var\(--space-1\)/);
  });

  it("does not highlight the Show parts button while open beyond the normal button states", () => {
    expect(appCss).not.toMatch(/file-header__parts-button[^{]*--open/);
    expect(appCss).not.toMatch(/file-header__parts-button\[aria-expanded/);
  });
});

describe("file header spacing", () => {
  it("insets the tall header by one step on every side and puts two steps between the tile and the text", () => {
    const body = ruleBody(".file-header--expandable");
    expect(body).toMatch(/padding:\s*var\(--space-1\);/);
    expect(body).toMatch(/gap:\s*var\(--space-2\);/);
  });

  it("spaces the name and the button row by one step", () => {
    expect(ruleBody(".file-header__main")).toMatch(/gap:\s*var\(--space-1\);/);
  });
});

describe("file header parts button size", () => {
  it("is as wide as its content, not stretched across the header", () => {
    expect(ruleBody(".file-header__parts-button")).toMatch(/width:\s*auto;/);
  });
});

describe("file header blurred backdrop", () => {
  it("fills the header behind its content, clipped to it, and never catches clicks", () => {
    const body = ruleBody(".file-header__backdrop");
    expect(body).toMatch(/position:\s*absolute/);
    expect(body).toMatch(/inset:\s*0;/);
    expect(body).toMatch(/overflow:\s*hidden/);
    expect(body).toMatch(/z-index:\s*var\(--z-behind\)/);
    expect(body).toMatch(/pointer-events:\s*none/);
    expect(ruleBody(".app-page-area")).toMatch(/isolation:\s*isolate/);
    expect(ruleBody(".file-header:not(.file-header--expandable)")).toMatch(/isolation:\s*isolate/);
  });

  it("blurs the picture with a named token and oversizes it so the blur has no soft edge", () => {
    const root = appCss.slice(0, appCss.indexOf("\n}"));
    expect(root).toMatch(/--backdrop-blur:\s*var\(--space-2\);/);
    expect(root).toMatch(/--backdrop-opacity:\s*0\.\d+;/);
    const body = ruleBody(".file-header__backdrop-image");
    expect(body).toMatch(/filter:\s*blur\(var\(--backdrop-blur\)\)/);
    expect(body).toMatch(/opacity:\s*var\(--backdrop-opacity\)/);
    expect(body).toMatch(/object-fit:\s*cover/);
    expect(body).toMatch(/inset:\s*calc\(-1 \* var\(--backdrop-blur\)\)/);
    expect(body).toMatch(/width:\s*calc\(100% \+ 2 \* var\(--backdrop-blur\)\)/);
    expect(body).toMatch(/height:\s*calc\(100% \+ 2 \* var\(--backdrop-blur\)\)/);
  });

  it("blurs nothing else in the header", () => {
    expect(ruleBody(".file-header__image")).not.toMatch(/blur\(/);
    expect(ruleBody(".file-header")).not.toMatch(/blur\(/);
  });
});

describe("file header backdrop behind the tab row", () => {
  it("names the tab row height once and gives the tab row exactly that height", () => {
    const root = appCss.slice(0, appCss.indexOf("\n}"));
    expect(root).toMatch(/--tab-row-height:\s*var\(--space-5\);/);
    expect(ruleBody(".tab-page__tabs")).toMatch(/min-height:\s*var\(--tab-row-height\);/);
  });

  it("extends the backdrop down over the tab row only on pages that have one", () => {
    const body = ruleBody(".app-page-area:has(.tab-page) .file-header__backdrop");
    expect(body).toMatch(/bottom:\s*calc\(-1 \* var\(--tab-row-height\)\);/);
    expect(ruleBody(".file-header__backdrop")).toMatch(/inset:\s*0;/);
  });

  it("lets the backdrop show through the header and the tab row while a picture is set", () => {
    expect(ruleBody(".app-page-area .file-header:has(.file-header__backdrop)")).toMatch(/background:\s*transparent;/);
    expect(ruleBody(".app-page-area:has(.file-header__backdrop) .tab-page__header")).toMatch(/background:\s*transparent;/);
  });
});

describe("Info tab fills the page to the right edge", () => {
  it("has no padding and reserves no scrollbar gutter, so nothing is left empty on the right", () => {
    const body = ruleBody(".tab-page__page:has(> .playback-tab__file-page)");
    expect(body).toMatch(/padding:\s*0;/);
    expect(body).toMatch(/scrollbar-gutter:\s*auto;/);
  });
});

describe("file header buttons use the primary text color", () => {
  it("colors the open, save and clear icons with the theme's primary text token, muted or not", () => {
    expect(ruleBody(".file-header__actions .btn--subtle")).toMatch(/color:\s*var\(--text_primary\);/);
  });

  it("colors the Show parts button with the same token", () => {
    expect(ruleBody(".file-header__parts-button")).toMatch(/color:\s*var\(--text_primary\);/);
  });

  it("uses no raw color value in either rule", () => {
    for (const selector of [".file-header__actions .btn--subtle", ".file-header__parts-button"]) {
      expect(ruleBody(selector)).not.toMatch(/#[0-9a-fA-F]{3,8}|rgb|hsl|white/);
    }
  });
});
