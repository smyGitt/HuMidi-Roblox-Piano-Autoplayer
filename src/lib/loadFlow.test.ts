import { describe, expect, it } from "vitest";
import { FLOW_STEPS, flowStack, isLastStep, nextStep, previousStep } from "./loadFlow";

describe("load flow steps", () => {
  it("runs Parts, then Playback, then Humanize", () => {
    expect(FLOW_STEPS).toEqual(["parts", "playback", "humanize"]);
  });

  it("moves forward until the last step", () => {
    expect(nextStep("parts")).toBe("playback");
    expect(nextStep("playback")).toBe("humanize");
    expect(nextStep("humanize")).toBeNull();
  });

  it("moves back until the first step", () => {
    expect(previousStep("humanize")).toBe("playback");
    expect(previousStep("playback")).toBe("parts");
    expect(previousStep("parts")).toBeNull();
  });

  it("knows only Humanize is the last step", () => {
    expect(FLOW_STEPS.map(isLastStep)).toEqual([false, false, true]);
  });

  it("stacks every step so far with the current one on top", () => {
    expect(flowStack("parts")).toEqual(["parts"]);
    expect(flowStack("playback")).toEqual(["parts", "playback"]);
    expect(flowStack("humanize")).toEqual(["parts", "playback", "humanize"]);
  });
});
