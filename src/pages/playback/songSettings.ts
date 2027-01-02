import { DEFAULT_CONFIG, type PlaybackConfig } from "./types";

/** What belongs to a song. Outputs, countdown and key layout stay with the machine. */
export const SONG_KEYS = [
  "tempo",
  "transpose",
  "pedal_style",
  "use_midi_pedal",
  "pedal_before_humanize",
  "hands_from_tracks",
  "simulate_hands",
  "enable_chord_roll",
  "random_accuracy",
  "timing_variance_min",
  "articulation_min",
  "velocity_variance_min",
  "vary_timing",
  "live_delay",
  "live_delay_beats",
  "live_delay_repeats",
  "timing_variance",
  "vary_articulation",
  "articulation",
  "vary_chord_release",
  "chord_release",
  "chord_release_min",
  "enable_drift_correction",
  "drift_decay_factor",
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
  "enable_tempo_sway",
  "tempo_sway_intensity",
  "invert_tempo_sway",
  "velocity_curve",
  "velocity_scale",
  "velocity_min",
  "velocity_max",
  "vary_velocity",
  "velocity_variance",
  "velocity_smoothness",
  "melody_accent",
  "left_hand_softness",
  "rush_accent",
] as const satisfies readonly (keyof PlaybackConfig)[];

export type SongSettings = Partial<Pick<PlaybackConfig, (typeof SONG_KEYS)[number]>>;
/** Keyed by the MIDI file's path. */
export type SongSettingsMap = Record<string, SongSettings>;

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Splits a change into the part a song keeps for itself and the rest. */
export function splitPatch(patch: Partial<PlaybackConfig>): [SongSettings, Partial<PlaybackConfig>] {
  const song: Record<string, unknown> = {};
  const rest: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(patch)) {
    ((SONG_KEYS as readonly string[]).includes(key) ? song : rest)[key] = value;
  }
  return [song as SongSettings, rest as Partial<PlaybackConfig>];
}

export function parseSongSettings(value: unknown): SongSettingsMap | undefined {
  if (!isObject(value)) return undefined;
  const result: SongSettingsMap = {};
  for (const [path, saved] of Object.entries(value)) {
    if (!isObject(saved)) continue;
    result[path] = Object.fromEntries(
      SONG_KEYS.filter((key) => typeof saved[key] === typeof DEFAULT_CONFIG[key]).map((key) => [key, saved[key]]),
    );
  }
  return result;
}
