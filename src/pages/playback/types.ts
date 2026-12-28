import type { ThresholdNode } from "../../lib/thresholdCurve";

export interface PlaybackConfig {
  midi_file: string;
  tempo: number;
  transpose: number;
  countdown: boolean;
  countdown_seconds: number;
  auto_focus_sober: boolean;
  release_pedal_on_start: boolean;
  use_88_key_layout: boolean;
  pedal_style: string;
  pedal_curve_on: ThresholdNode[];
  pedal_curve_off: ThresholdNode[];
  debug_mode: boolean;
  simulate_hands: boolean;
  hands_from_tracks: boolean;
  enable_chord_roll: boolean;
  vary_timing: boolean;
  timing_variance: number;
  vary_articulation: boolean;
  articulation: number;
  enable_drift_correction: boolean;
  drift_decay_factor: number;
  enable_mistakes: boolean;
  mistake_chance: number;
  vary_velocity: boolean;
  velocity_variance: number;
  velocity_smoothness: number;
  melody_accent: number;
  left_hand_softness: number;
  rush_accent: number;
  enable_tempo_sway: boolean;
  tempo_sway_intensity: number;
  invert_tempo_sway: boolean;
  use_midi_pedal: boolean;
  pedal_before_humanize: boolean;
  velocity_keys: boolean;
  velocity_curve: number;
  midi_connect: boolean;
  velocity_scale: number;
  velocity_min: number;
  velocity_max: number;
}

export const NO_PEDAL_STYLE = "none";

export const PEDAL_MAPPING: Record<string, string> = {
  None: NO_PEDAL_STYLE,
  PedalAI: "ai",
  Adaptive: "hybrid",
  Rhythmic: "rhythmic",
  Harmonic: "legato",
};

export const DEFAULT_CONFIG: PlaybackConfig = {
  midi_file: "",
  tempo: 100,
  transpose: 0,
  countdown: true,
  countdown_seconds: 3,
  auto_focus_sober: true,
  release_pedal_on_start: false,
  use_88_key_layout: false,
  pedal_style: "ai",
  pedal_curve_on: [],
  pedal_curve_off: [],
  debug_mode: false,
  simulate_hands: false,
  hands_from_tracks: true,
  enable_chord_roll: false,
  vary_timing: false,
  timing_variance: 0.01,
  vary_articulation: false,
  articulation: 95,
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
  enable_tempo_sway: false,
  tempo_sway_intensity: 0.015,
  invert_tempo_sway: false,
  use_midi_pedal: true,
  pedal_before_humanize: true,
  velocity_keys: false,
  velocity_curve: 1,
  midi_connect: false,
  velocity_scale: 100,
  velocity_min: 1,
  velocity_max: 127,
};
