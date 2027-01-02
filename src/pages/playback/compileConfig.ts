import type { PlaybackConfig } from "./types";

export const NOTES_CONFIG_KEYS: readonly (keyof PlaybackConfig)[] = [
  "simulate_hands",
  "hands_from_tracks",
  "random_accuracy",
  "timing_variance_min",
  "articulation_min",
  "velocity_variance_min",
  "vary_timing",
  "timing_variance",
  "vary_articulation",
  "articulation",
  "vary_chord_release",
  "chord_release",
  "chord_release_min",
  "enable_drift_correction",
  "drift_decay_factor",
  "enable_chord_roll",
  "enable_tempo_sway",
  "tempo_sway_intensity",
  "invert_tempo_sway",
  "enable_mistakes",
  "mistake_chance",
  "vary_tempo",
  "tempo_vary_min",
  "tempo_vary_max",
  "mistake_speed",
  "mistake_repeat",
  "mistake_hands",
  "mistake_skip",
  "mistake_reach",
  "vary_velocity",
  "velocity_variance",
  "velocity_smoothness",
  "melody_accent",
  "left_hand_softness",
  "rush_accent",
  "tempo",
  "use_88_key_layout",
  "live_delay",
  "live_delay_beats",
  "live_delay_repeats",
];

export const PEDAL_CONFIG_KEYS: readonly (keyof PlaybackConfig)[] = [
  "pedal_style",
  "pedal_curve_on",
  "pedal_curve_off",
  "use_midi_pedal",
  "pedal_before_humanize",
];

export function pickConfig(config: PlaybackConfig, keys: readonly (keyof PlaybackConfig)[]): Partial<PlaybackConfig> {
  const picked: Record<string, unknown> = {};
  for (const key of keys) picked[key] = config[key];
  return picked as Partial<PlaybackConfig>;
}

function sameValue(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== "object" || typeof b !== "object") return false;
  return JSON.stringify(a) === JSON.stringify(b);
}

export function configDiffers(
  config: PlaybackConfig,
  compiled: Partial<PlaybackConfig> | null,
  keys: readonly (keyof PlaybackConfig)[],
): boolean {
  if (compiled === null) return false;
  return keys.some((key) => !sameValue(config[key], compiled[key]));
}
