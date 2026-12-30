import type { PlaybackConfig } from "./types";

/** Every preset sets the same keys, so switching never leaves something of the last one behind. */
const CLEAN = {
  vary_timing: false,
  timing_variance: 0.01,
  vary_articulation: false,
  articulation: 95,
  enable_chord_roll: false,
  enable_tempo_sway: false,
  tempo_sway_intensity: 0.015,
  invert_tempo_sway: false,
  enable_drift_correction: false,
  drift_decay_factor: 25,
  enable_mistakes: false,
  mistake_chance: 0.5,
  vary_velocity: false,
  velocity_variance: 6,
  velocity_smoothness: 70,
  melody_accent: 6,
  left_hand_softness: 6,
  rush_accent: 8,
} satisfies Partial<PlaybackConfig>;

export const HUMANIZE_PRESETS: Record<string, Partial<PlaybackConfig>> = {
  Clean: CLEAN,
  Natural: {
    ...CLEAN,
    vary_timing: true,
    vary_articulation: true,
    enable_chord_roll: true,
    enable_tempo_sway: true,
    enable_drift_correction: true,
    vary_velocity: true,
    rush_accent: 6,
  },
  Sloppy: {
    ...CLEAN,
    vary_timing: true,
    timing_variance: 0.025,
    vary_articulation: true,
    articulation: 85,
    enable_chord_roll: true,
    enable_tempo_sway: true,
    tempo_sway_intensity: 0.03,
    enable_drift_correction: true,
    drift_decay_factor: 60,
    enable_mistakes: true,
    mistake_chance: 1.5,
    vary_velocity: true,
    velocity_variance: 10,
    velocity_smoothness: 50,
    melody_accent: 8,
    rush_accent: 12,
  },
};

export function matchesPreset(config: PlaybackConfig, preset: Partial<PlaybackConfig>): boolean {
  return Object.entries(preset).every(([key, value]) => config[key as keyof PlaybackConfig] === value);
}
