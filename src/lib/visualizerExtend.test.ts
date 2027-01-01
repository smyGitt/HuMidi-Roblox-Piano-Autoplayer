import { describe, expect, it } from "vitest";
import { isVisualizerExtended, parseExtendMode } from "./visualizerExtend";

const base = { mode: "manual" as const, manualExtended: false, playing: false, panelOpen: true };

describe("isVisualizerExtended", () => {
  it("follows the manual choice in manual mode, whatever playback does", () => {
    expect(isVisualizerExtended({ ...base, manualExtended: true, playing: false })).toBe(true);
    expect(isVisualizerExtended({ ...base, manualExtended: false, playing: true })).toBe(false);
  });

  it("extends while playing and retracts when stopped in AUTO mode, ignoring the manual choice", () => {
    expect(isVisualizerExtended({ ...base, mode: "auto", playing: true })).toBe(true);
    expect(isVisualizerExtended({ ...base, mode: "auto", playing: false, manualExtended: true })).toBe(false);
  });

  it("is never extended while the panel is closed", () => {
    expect(isVisualizerExtended({ ...base, panelOpen: false, manualExtended: true })).toBe(false);
    expect(isVisualizerExtended({ ...base, panelOpen: false, mode: "auto", playing: true })).toBe(false);
  });
});

describe("parseExtendMode", () => {
  it("accepts only the two modes", () => {
    expect(parseExtendMode("auto")).toBe("auto");
    expect(parseExtendMode("manual")).toBe("manual");
    expect(parseExtendMode("wide")).toBeUndefined();
    expect(parseExtendMode(3)).toBeUndefined();
  });
});
