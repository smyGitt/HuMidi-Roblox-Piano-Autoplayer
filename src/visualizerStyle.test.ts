import { describe, expect, it } from "vitest";
import { appCss, ruleBody } from "./test/appCss";

describe("visualizer panel style", () => {
  it("draws the piano at half the height it had at the aspect ratio 6, so the ratio is 12", () => {
    expect(appCss).toMatch(/--piano-panel-aspect-ratio:\s*12;/);
    expect(ruleBody(".visualizer-panel .piano-keyboard__keys")).toMatch(/aspect-ratio:\s*var\(--piano-panel-aspect-ratio\)/);
  });

  it("hides the sidebar and the page while extended, and lets the panel take the whole width", () => {
    expect(appCss).toMatch(/\.app-body--visualizer-extended \.sidebar,\s*\.app-body--visualizer-extended \.app-page-area\s*\{\s*display:\s*none/);
    const panel = ruleBody(".app-body--visualizer-extended .visualizer-panel");
    expect(panel).toMatch(/flex:\s*1/);
    expect(panel).toMatch(/margin-left:\s*0/);
  });
});
