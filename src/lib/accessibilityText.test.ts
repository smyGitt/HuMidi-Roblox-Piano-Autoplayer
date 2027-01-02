import { describe, expect, it } from "vitest";
import { ACCESSIBILITY_NEEDED, ACCESSIBILITY_REAPPLY_TIP, ACCESSIBILITY_STEPS } from "./accessibilityText";

describe("accessibility text", () => {
  it("names the permission and the settings path", () => {
    expect(ACCESSIBILITY_NEEDED).toContain("Accessibility permission");
    expect(ACCESSIBILITY_STEPS).toContain("System Settings > Privacy & Security > Accessibility");
    expect(ACCESSIBILITY_STEPS).toContain("+ button");
  });

  it("tells a user whose entry is already ticked to remove it with minus, add it with plus, tick it and restart", () => {
    expect(ACCESSIBILITY_REAPPLY_TIP).toContain("already ticked");
    expect(ACCESSIBILITY_REAPPLY_TIP).toContain("remove it with the - button");
    expect(ACCESSIBILITY_REAPPLY_TIP).toContain("add it again with the + button");
    expect(ACCESSIBILITY_REAPPLY_TIP).toContain("restart HuMidi");
  });
});
