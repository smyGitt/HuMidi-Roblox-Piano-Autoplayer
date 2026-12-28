import { describe, expect, it } from "vitest";
import { onCountSummary, optionsSummary, pedalAiSummary, performanceSummary, tempoSummary } from "./sectionSummaries";
import { DEFAULT_CONFIG } from "./types";

const ALL_OPTIONS_OFF = {
  ...DEFAULT_CONFIG,
  use_88_key_layout: false,
  countdown: false,
  release_pedal_on_start: false,
  debug_mode: false,
};

describe("tempoSummary", () => {
  it("shows the speed and the resulting BPM", () => {
    expect(tempoSummary(150, 120)).toBe("150%, 180 BPM");
  });

  it("rounds a speed and BPM typed as a BPM to one decimal", () => {
    expect(tempoSummary(83.3333, 120)).toBe("83.3%, 100 BPM");
  });

  it("leaves the BPM out when no song gives one", () => {
    expect(tempoSummary(100, 0)).toBe("100%");
  });
});

describe("performanceSummary", () => {
  it("shows the pedal style by its label and the transpose", () => {
    expect(performanceSummary({ ...DEFAULT_CONFIG, pedal_style: "none", transpose: -3 })).toBe("None, -3 st");
  });

  it("falls back to PedalAI for an unknown style, like the dropdown", () => {
    expect(performanceSummary({ ...DEFAULT_CONFIG, pedal_style: "???", transpose: 0 })).toBe("PedalAI, 0 st");
  });
});

describe("optionsSummary", () => {
  it("says so when every option is off", () => {
    expect(optionsSummary(ALL_OPTIONS_OFF)).toBe("All off");
  });

  it("lists every option that is on", () => {
    const config = {
      ...ALL_OPTIONS_OFF,
      use_88_key_layout: true,
      countdown: true,
      release_pedal_on_start: true,
      debug_mode: true,
    };
    expect(optionsSummary(config)).toBe("88-Key Layout, Countdown, Release Spacebar at Start, Debug Output");
  });
});

describe("pedalAiSummary", () => {
  it("says whether pedal events were generated", () => {
    expect(pedalAiSummary(true)).toBe("Generated");
    expect(pedalAiSummary(false)).toBe("Not generated");
  });
});

describe("onCountSummary", () => {
  it("counts the switches that are on", () => {
    expect(onCountSummary([true, false, true])).toBe("2 on");
    expect(onCountSummary([false, false])).toBe("0 on");
  });
});
