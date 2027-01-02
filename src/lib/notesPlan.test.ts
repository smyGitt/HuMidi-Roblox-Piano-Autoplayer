import { describe, expect, it } from "vitest";
import { planNotes, sameSelection } from "./notesPlan";

describe("sameSelection", () => {
  it("is true for the same tracks and roles in the same order", () => {
    expect(sameSelection([[0, "Auto-Detect"], [1, "Left Hand"]], [[0, "Auto-Detect"], [1, "Left Hand"]])).toBe(true);
  });

  it("is true for two empty selections", () => {
    expect(sameSelection([], [])).toBe(true);
  });

  it("is false when a role differs", () => {
    expect(sameSelection([[0, "Auto-Detect"]], [[0, "Left Hand"]])).toBe(false);
  });

  it("is false when a track differs", () => {
    expect(sameSelection([[0, "Auto-Detect"]], [[1, "Auto-Detect"]])).toBe(false);
  });

  it("is false when the lengths differ", () => {
    expect(sameSelection([[0, "Auto-Detect"]], [[0, "Auto-Detect"], [1, "Auto-Detect"]])).toBe(false);
  });

  it("is false when the order differs", () => {
    expect(sameSelection([[0, "Auto-Detect"], [1, "Auto-Detect"]], [[1, "Auto-Detect"], [0, "Auto-Detect"]])).toBe(false);
  });
});

describe("planNotes", () => {
  it("compiles when nothing is compiled yet", () => {
    expect(planNotes({ compiled: false, sameParts: true, dirty: false, recompileIfDirty: true })).toBe("compile");
  });

  it("compiles from scratch when the parts changed, even if the settings are clean", () => {
    expect(planNotes({ compiled: true, sameParts: false, dirty: false, recompileIfDirty: true })).toBe("compile");
    expect(planNotes({ compiled: true, sameParts: false, dirty: true, recompileIfDirty: false })).toBe("compile");
  });

  it("skips when compiled with the same parts and the settings are clean", () => {
    expect(planNotes({ compiled: true, sameParts: true, dirty: false, recompileIfDirty: true })).toBe("skip");
    expect(planNotes({ compiled: true, sameParts: true, dirty: false, recompileIfDirty: false })).toBe("skip");
  });

  it("recompiles and keeps the curves when the settings changed and a recompile was asked for", () => {
    expect(planNotes({ compiled: true, sameParts: true, dirty: true, recompileIfDirty: true })).toBe("recompile");
  });

  it("skips a dirty compile when a recompile was not asked for", () => {
    expect(planNotes({ compiled: true, sameParts: true, dirty: true, recompileIfDirty: false })).toBe("skip");
  });
});
