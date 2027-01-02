import { DEFAULT_CONFIG, type PlaybackConfig } from "./types";

function defaultsFor<K extends keyof PlaybackConfig>(keys: readonly K[]): Pick<PlaybackConfig, K> {
  return Object.fromEntries(keys.map((key) => [key, DEFAULT_CONFIG[key]])) as Pick<PlaybackConfig, K>;
}

export const TIMING_AND_FEEL_DEFAULTS = defaultsFor([
  "random_accuracy",
  "vary_timing",
  "timing_variance",
  "timing_variance_min",
  "vary_articulation",
  "articulation",
  "articulation_min",
  "vary_chord_release",
  "chord_release",
  "chord_release_min",
  "vary_tempo",
  "tempo_vary_min",
  "tempo_vary_max",
  "enable_tempo_sway",
  "tempo_sway_intensity",
  "invert_tempo_sway",
]);

export const HANDS_AND_IMPERFECTION_DEFAULTS = defaultsFor([
  "enable_drift_correction",
  "drift_decay_factor",
  "enable_mistakes",
  "mistake_chance",
  "mistake_speed",
  "mistake_repeat",
  "mistake_hands",
  "mistake_skip",
  "mistake_reach",
]);

export const VELOCITY_HUMANIZE_DEFAULTS = defaultsFor([
  "vary_velocity",
  "velocity_variance",
  "velocity_variance_min",
  "velocity_smoothness",
  "melody_accent",
  "left_hand_softness",
  "rush_accent",
]);
