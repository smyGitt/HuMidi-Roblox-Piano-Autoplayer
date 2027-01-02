import { describe, expect, it } from "vitest";
import { HANDS_AND_IMPERFECTION_DEFAULTS, TIMING_AND_FEEL_DEFAULTS } from "./humanizeDefaults";
import { DEFAULT_CONFIG } from "./types";

describe("humanize card defaults", () => {
  it("Timing & Feel resets exactly its switches and sliders to their defaults", () => {
    expect(TIMING_AND_FEEL_DEFAULTS).toEqual({
      random_accuracy: DEFAULT_CONFIG.random_accuracy,
      vary_timing: DEFAULT_CONFIG.vary_timing,
      timing_variance: DEFAULT_CONFIG.timing_variance,
      timing_variance_min: DEFAULT_CONFIG.timing_variance_min,
      vary_articulation: DEFAULT_CONFIG.vary_articulation,
      articulation: DEFAULT_CONFIG.articulation,
      articulation_min: DEFAULT_CONFIG.articulation_min,
      vary_chord_release: DEFAULT_CONFIG.vary_chord_release,
      chord_release: DEFAULT_CONFIG.chord_release,
      chord_release_min: DEFAULT_CONFIG.chord_release_min,
      vary_tempo: DEFAULT_CONFIG.vary_tempo,
      tempo_vary_min: DEFAULT_CONFIG.tempo_vary_min,
      tempo_vary_max: DEFAULT_CONFIG.tempo_vary_max,
      enable_tempo_sway: DEFAULT_CONFIG.enable_tempo_sway,
      tempo_sway_intensity: DEFAULT_CONFIG.tempo_sway_intensity,
      invert_tempo_sway: DEFAULT_CONFIG.invert_tempo_sway,
    });
  });

  it("Hands & Imperfection resets exactly its switches and sliders to their defaults", () => {
    expect(HANDS_AND_IMPERFECTION_DEFAULTS).toEqual({
      enable_drift_correction: DEFAULT_CONFIG.enable_drift_correction,
      drift_decay_factor: DEFAULT_CONFIG.drift_decay_factor,
      enable_mistakes: DEFAULT_CONFIG.enable_mistakes,
      mistake_chance: DEFAULT_CONFIG.mistake_chance,
      mistake_speed: DEFAULT_CONFIG.mistake_speed,
      mistake_repeat: DEFAULT_CONFIG.mistake_repeat,
      mistake_hands: DEFAULT_CONFIG.mistake_hands,
      mistake_skip: DEFAULT_CONFIG.mistake_skip,
      mistake_reach: DEFAULT_CONFIG.mistake_reach,
    });
  });

  it("the two cards share no setting, so one reset never touches the other", () => {
    const timing = Object.keys(TIMING_AND_FEEL_DEFAULTS);
    const hands = Object.keys(HANDS_AND_IMPERFECTION_DEFAULTS);
    expect(timing.filter((key) => hands.includes(key))).toEqual([]);
  });
});
