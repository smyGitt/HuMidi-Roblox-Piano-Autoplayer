import { afterEach, describe, expect, it } from "vitest";
import { measureRequiredWidth, visualizerPanelFits } from "./visualizerPanelFit";

const REQUIRED = 992;

describe("visualizerPanelFits", () => {
  it("fits when the window is exactly as wide as the layout needs", () => {
    expect(visualizerPanelFits(REQUIRED, REQUIRED)).toBe(true);
  });

  it("fits in a wider window", () => {
    expect(visualizerPanelFits(REQUIRED + 1, REQUIRED)).toBe(true);
    expect(visualizerPanelFits(1920, REQUIRED)).toBe(true);
  });

  it("does not fit one pixel short", () => {
    expect(visualizerPanelFits(REQUIRED - 1, REQUIRED)).toBe(false);
  });

  it("does not fit at the smallest window", () => {
    expect(visualizerPanelFits(796, REQUIRED)).toBe(false);
  });

  it("counts an unknown requirement as fitting, so nothing is closed by mistake", () => {
    expect(visualizerPanelFits(300, 0)).toBe(true);
    expect(visualizerPanelFits(300, Number.NaN)).toBe(true);
  });
});

describe("measureRequiredWidth", () => {
  const original = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetWidth");

  afterEach(() => {
    if (original) Object.defineProperty(HTMLElement.prototype, "offsetWidth", original);
    document.querySelectorAll("[data-layout-probe]").forEach((node) => node.remove());
  });

  it("reads the width the layout token resolves to from a throwaway probe element", () => {
    let seenStyle = "";
    Object.defineProperty(HTMLElement.prototype, "offsetWidth", {
      configurable: true,
      get() {
        seenStyle = (this as HTMLElement).style.width;
        return REQUIRED;
      },
    });
    expect(measureRequiredWidth()).toBe(REQUIRED);
    expect(seenStyle).toBe("var(--visualizer-panel-collapse-width)");
  });

  it("removes the probe again", () => {
    measureRequiredWidth();
    expect(document.querySelector("[data-layout-probe]")).toBeNull();
  });
});
