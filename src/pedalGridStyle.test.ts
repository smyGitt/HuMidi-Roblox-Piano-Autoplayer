import { describe, expect, it } from "vitest";
import { appCss } from "./test/appCss";

const drawersCss: string = Object.values(
  import.meta.glob<string>("/src/styles/drawers.css", { query: "?raw", import: "default", eager: true }),
)[0].replace(/\r\n/g, "\n");

function drawersRule(selector: string): string {
  const start = drawersCss.indexOf(`\n${selector} {`);
  if (start === -1) throw new Error(`no rule for ${selector}`);
  const open = drawersCss.indexOf("{", start);
  return drawersCss.slice(open + 1, drawersCss.indexOf("}", open));
}

const LINE_TILE = ".humanize-grid.humanize-grid--line .btn.humanize-grid__tile";

const CLASSIC_SCROLLBAR_WIDTH = 15;
const SIDES = 2;
const TILE_COUNT = 2;
const SPACE_STEP = 8;
const EXPECTED_TILE_SIZE = 208;

function tokenPx(name: string): number {
  const match = appCss.match(new RegExp(`${name}:\\s*([^;]+);`));
  if (!match) throw new Error(`no token ${name}`);
  const value = match[1].trim();
  const px = value.match(/^(\d+)px$/);
  if (px) return Number(px[1]);
  const alias = value.match(/^var\((--[\w-]+)\)$/);
  if (alias) return tokenPx(alias[1]);
  throw new Error(`cannot resolve ${name}: ${value}`);
}

describe("pedal tile row style", () => {
  it("is one flex row that never wraps, centred in the drawer", () => {
    const body = drawersRule(".humanize-grid__line");
    expect(body).toMatch(/display:\s*flex/);
    expect(body).toMatch(/flex-wrap:\s*nowrap/);
    expect(body).toMatch(/justify-content:\s*center/);
    expect(body).toMatch(/gap:\s*var\(--humanize-grid-gap\)/);
    expect(body).not.toMatch(/display:\s*grid|grid-template|1fr|repeat\(/);
    expect(body).not.toMatch(/\d+px/);
  });

  it("gives every tile one fixed token size, square, whatever the drawer width", () => {
    const body = drawersRule(LINE_TILE);
    expect(body).toMatch(/width:\s*var\(--pedal-tile-size\)/);
    expect(body).toMatch(/height:\s*var\(--pedal-tile-size\)/);
    expect(body).toMatch(/flex:\s*none/);
    expect(body).not.toMatch(/aspect-ratio|container-type|%|fr\b|auto|cqw|min-width/);
    expect(body).not.toMatch(/\d+px/);
  });

  it("defines the tile size once in :root as a space token, and no column count", () => {
    expect(appCss).toMatch(/--pedal-tile-size:\s*var\(--space-\d+\);/);
    expect(appCss).not.toMatch(/--pedal-tile-columns/);
    expect(drawersCss).not.toMatch(/--pedal-tile-columns/);
  });

  function rowWidth(tile: number): number {
    return TILE_COUNT * tile + (TILE_COUNT - 1) * tokenPx("--humanize-grid-gap");
  }

  function narrowestContent(): number {
    return tokenPx("--drawer-max-width") - SIDES * tokenPx("--space-2") - CLASSIC_SCROLLBAR_WIDTH;
  }

  it("fits the two tiles and the gap in the narrowest drawer content", () => {
    expect(rowWidth(tokenPx("--pedal-tile-size"))).toBeLessThanOrEqual(narrowestContent());
  });

  it("is the biggest space step that still fits, so one more step would overflow", () => {
    expect(tokenPx("--pedal-tile-size")).toBe(EXPECTED_TILE_SIZE);
    expect(rowWidth(tokenPx("--pedal-tile-size") + SPACE_STEP)).toBeGreaterThan(narrowestContent());
  });

  it("does not need room for a third tile", () => {
    expect(rowWidth(tokenPx("--pedal-tile-size")) + tokenPx("--pedal-tile-size") + tokenPx("--humanize-grid-gap")).toBeGreaterThan(narrowestContent());
  });

  it("keeps the padding and text a fixed size, not relative to the tile", () => {
    const label = drawersRule(".humanize-grid--line .humanize-grid__label");
    expect(label).toMatch(/text-overflow:\s*ellipsis/);
    expect(label).toMatch(/overflow:\s*hidden/);
    const desc = drawersRule(".humanize-grid--line .humanize-grid__desc");
    expect(desc).toMatch(/overflow:\s*hidden/);
    expect(desc).toMatch(/-webkit-line-clamp:\s*var\(--pedal-desc-lines\)/);
  });

  it("stretches the grid across the pedal page", () => {
    const body = drawersRule(".humanize-grid.humanize-grid--line");
    expect(body).toMatch(/align-self:\s*stretch/);
    expect(body).toMatch(/width:\s*100%/);
  });
});

describe("pedal generate button style", () => {
  it("is a full width flex row with the shared gap", () => {
    const body = drawersRule(".pedal-thresholds__generate");
    expect(body).toMatch(/display:\s*flex/);
    expect(body).toMatch(/gap:\s*var\(--space-1\)/);
    expect(body).toMatch(/width:\s*100%/);
  });

  it("keeps its natural width beside Edit curve, fills the row when alone, and is a transparent pill drawn with an outline, never a border", () => {
    const body = drawersRule(".pedal-thresholds .btn.pedal-generate");
    expect(body).toMatch(/flex:\s*none/);
    expect(drawersRule(".pedal-thresholds__generate > .btn.pedal-generate:only-child")).toMatch(/flex:\s*1/);
    expect(body).toMatch(/border-radius:\s*var\(--radius-pill\)/);
    expect(body).toMatch(/background:\s*transparent/);
    expect(body).toMatch(/outline:\s*var\(--border-width\) solid var\(--border\)/);
    expect(body).toMatch(/outline-offset:\s*calc\(-1 \* var\(--border-width\)\)/);
    expect(body).not.toMatch(/(^|[\s;])border(-top|-right|-bottom|-left)?(-width|-style|-color)?\s*:/);
    expect(body).not.toMatch(/\d+px/);
    expect(drawersRule(".pedal-thresholds .btn.pedal-generate:disabled")).toMatch(/background:\s*transparent/);
  });

  it("lets Edit curve take the remaining width as a filled pill", () => {
    const body = drawersRule(".pedal-thresholds .btn.pedal-edit-curves");
    expect(body).toMatch(/flex:\s*1/);
    expect(body).toMatch(/border-radius:\s*var\(--radius-pill\)/);
  });
});

describe("pedal tile picture style", () => {
  it("keeps the Humanize blur on the shared layer, grown past the tile edge so the blur has no soft rim", () => {
    const shared = drawersRule(".humanize-grid__bg");
    expect(shared).toMatch(/filter:\s*blur\(var\(--tile-image-blur\)\)/);
    expect(shared).toMatch(/inset:\s*calc\(-1 \* var\(--space-2\)\)/);
  });

  it("blurs the pedal pictures with the shared Humanize token, with no pedal blur token, and grows the layer only by that blur", () => {
    expect(appCss).not.toContain("--pedal-tile-image-blur");
    expect(drawersCss).not.toContain("--pedal-tile-image-blur");
    const body = drawersRule(".humanize-grid--line .humanize-grid__bg");
    expect(body).not.toMatch(/filter/);
    expect(body).toMatch(/inset:\s*calc\(-1 \* var\(--tile-image-blur\)\)/);
  });

  it("covers the square from a position token so the faces stay in view", () => {
    const body = drawersRule(".humanize-grid--line .humanize-grid__bg");
    expect(body).toMatch(/background-size:\s*cover/);
    expect(body).toMatch(/background-position:\s*var\(--pedal-tile-image-position\)/);
    expect(appCss).toMatch(/--pedal-tile-image-position:\s*center;/);
  });

  it("darkens every picture tile from transparent at the top of the text to dark at the bottom, with one token shared by both grids", () => {
    expect(appCss).toMatch(/--tile-image-scrim:\s*linear-gradient\(to bottom,\s*transparent \d+%,\s*color-mix\(in srgb, black \d+%, transparent\)\);/);
    expect(drawersRule(".humanize-grid__tile--image::before")).toMatch(/background:\s*var\(--tile-image-scrim\)/);
  });

  it("uses the shared Humanize scrim, with no pedal scrim of its own", () => {
    expect(appCss).not.toContain("--pedal-tile-scrim");
    expect(drawersCss).not.toContain("--pedal-tile-scrim");
    expect(drawersCss).not.toMatch(/humanize-grid--line \.humanize-grid__tile--image::before/);
  });
});
