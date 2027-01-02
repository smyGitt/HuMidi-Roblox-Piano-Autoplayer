import { describe, expect, it } from "vitest";
import { accentContrast, contrastRatio, MIN_TEXT_CONTRAST } from "./contrast";
import { applyThemeToRoot, THEMES } from "./tokens";

describe("contrastRatio", () => {
  it("is 21 for black on white and 1 for a colour on itself", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(contrastRatio("#58a6ff", "#58a6ff")).toBeCloseTo(1, 5);
  });

  it("is the same whichever colour comes first, and reads short hex", () => {
    expect(contrastRatio("#fff", "#000")).toBeCloseTo(contrastRatio("#000000", "#ffffff") ?? NaN, 5);
  });

  it("is null for a colour it cannot read", () => {
    expect(contrastRatio("not a colour", "#ffffff")).toBeNull();
  });
});

describe("accentContrast", () => {
  it("keeps the normal text colour when it is readable on the accent", () => {
    expect(accentContrast("#1a3a8a", "#ffffff", "#000000")).toBe("#ffffff");
  });

  it("switches to the background colour when the normal text is too faint on the accent", () => {
    expect(accentContrast("#58a6ff", "#e6edf3", "#131316")).toBe("#131316");
    expect(accentContrast("#00d0ea", "#ffffff", "#000000")).toBe("#000000");
  });

  it("picks the better of the two when neither reaches the minimum", () => {
    const mid = "#808080";
    const pick = accentContrast(mid, "#a0a0a0", "#606060");
    const textRatio = contrastRatio(mid, "#a0a0a0")!;
    const bgRatio = contrastRatio(mid, "#606060")!;
    expect(pick).toBe(textRatio >= bgRatio ? "#a0a0a0" : "#606060");
  });

  it("falls back to the text colour for an unreadable accent", () => {
    expect(accentContrast("nonsense", "#ffffff", "#000000")).toBe("#ffffff");
  });
});

describe("every built-in theme", () => {
  it("gets a readable label on its accent buttons", () => {
    for (const { name, tokens } of THEMES) {
      const label = accentContrast(tokens.accent, tokens.text_primary, tokens.bg_primary);
      const ratio = contrastRatio(tokens.accent, label)!;
      const text = contrastRatio(tokens.accent, tokens.text_primary)!;
      expect(ratio, name).toBeGreaterThanOrEqual(Math.min(MIN_TEXT_CONTRAST, Math.max(text, contrastRatio(tokens.accent, tokens.bg_primary)!)));
      expect(ratio, name).toBeGreaterThan(3);
    }
  });

  it("publishes the chosen label colour as --accent_contrast", () => {
    const root = document.createElement("div");
    for (const theme of THEMES) {
      applyThemeToRoot(theme, root);
      expect(root.style.getPropertyValue("--accent_contrast")).toBe(
        accentContrast(theme.tokens.accent, theme.tokens.text_primary, theme.tokens.bg_primary),
      );
    }
  });
});
