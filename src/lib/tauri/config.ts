import type { PlaybackConfig } from "../../pages/playback/types";
import type { ThresholdNode } from "../thresholdCurve";

export interface BackendPlaybackConfig {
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
  vary_velocity: boolean;
  velocity_variance: number;
  velocity_smoothness: number;
  melody_accent: number;
  left_hand_softness: number;
  rush_accent: number;
  enable_chord_roll: boolean;
  random_accuracy: boolean;
  timing_variance_min: number;
  articulation_min: number;
  velocity_variance_min: number;
  vary_timing: boolean;
  timing_variance: number;
  vary_articulation: boolean;
  articulation: number;
  vary_chord_release: boolean;
  chord_release: number;
  chord_release_min: number;
  enable_drift_correction: boolean;
  drift_decay_factor: number;
  enable_mistakes: boolean;
  mistake_chance: number;
  vary_tempo: boolean;
  tempo_vary_min: number;
  tempo_vary_max: number;
  mistake_speed: number;
  mistake_repeat: number;
  mistake_hands: number;
  mistake_skip: number;
  mistake_reach: number;
  enable_tempo_sway: boolean;
  tempo_sway_intensity: number;
  invert_tempo_sway: boolean;
  use_midi_pedal: boolean;
  use_ai_pedal: boolean;
  pedal_before_humanize: boolean;
  velocity_keys: boolean;
  live_delay: boolean;
  live_delay_beats: number;
  live_delay_repeats: number;
  live_delay_bpm: number;
  velocity_curve: number;
  midi_connect: boolean;
  velocity_scale: number;
  velocity_min: number;
  velocity_max: number;
}

export function toBackendConfig(config: PlaybackConfig, midiFile: string): BackendPlaybackConfig {
  return {
    midi_file: midiFile,
    tempo: config.tempo / 100,
    transpose: config.transpose,
    countdown: config.countdown,
    countdown_seconds: config.countdown_seconds,
    auto_focus_sober: config.auto_focus_sober,
    release_pedal_on_start: config.release_pedal_on_start,
    use_88_key_layout: config.use_88_key_layout,
    pedal_style: config.pedal_style,
    pedal_curve_on: config.pedal_curve_on,
    pedal_curve_off: config.pedal_curve_off,
    debug_mode: config.debug_mode,
    simulate_hands: config.simulate_hands,
    hands_from_tracks: config.hands_from_tracks,
    vary_velocity: config.vary_velocity,
    velocity_variance: config.velocity_variance,
    velocity_smoothness: config.velocity_smoothness,
    melody_accent: config.melody_accent,
    left_hand_softness: config.left_hand_softness,
    rush_accent: config.rush_accent,
    enable_chord_roll: config.enable_chord_roll,
    random_accuracy: config.random_accuracy,
    timing_variance_min: config.timing_variance_min,
    articulation_min: config.articulation_min / 100,
    velocity_variance_min: config.velocity_variance_min,
    vary_timing: config.vary_timing,
    timing_variance: config.timing_variance,
    vary_articulation: config.vary_articulation,
    articulation: config.articulation / 100,
    vary_chord_release: config.vary_chord_release,
    chord_release: config.chord_release / 100,
    chord_release_min: config.chord_release_min / 100,
    enable_drift_correction: config.enable_drift_correction,
    drift_decay_factor: config.drift_decay_factor / 100,
    enable_mistakes: config.enable_mistakes,
    mistake_chance: config.mistake_chance,
    vary_tempo: config.vary_tempo,
    tempo_vary_min: config.tempo_vary_min,
    tempo_vary_max: config.tempo_vary_max,
    mistake_speed: config.mistake_speed,
    mistake_repeat: config.mistake_repeat,
    mistake_hands: config.mistake_hands,
    mistake_skip: config.mistake_skip,
    mistake_reach: config.mistake_reach,
    enable_tempo_sway: config.enable_tempo_sway,
    tempo_sway_intensity: config.tempo_sway_intensity,
    invert_tempo_sway: config.invert_tempo_sway,
    use_midi_pedal: config.use_midi_pedal,
    use_ai_pedal: false,
    pedal_before_humanize: config.pedal_before_humanize,
    velocity_keys: config.velocity_keys,
    live_delay: config.live_delay,
    live_delay_beats: config.live_delay_beats,
    live_delay_repeats: config.live_delay_repeats,
    live_delay_bpm: config.live_delay_bpm,
    velocity_curve: config.velocity_curve,
    midi_connect: config.midi_connect,
    velocity_scale: config.velocity_scale,
    velocity_min: config.velocity_min,
    velocity_max: config.velocity_max,
  };
}

const PERCENT = 100;

const PERCENT_DECIMALS = 6;

function fractionToPercent(fraction: number): number {
  return Number((fraction * PERCENT).toFixed(PERCENT_DECIMALS));
}

export function fromBackendConfig(backend: BackendPlaybackConfig): PlaybackConfig {
  return {
    midi_file: backend.midi_file,
    tempo: fractionToPercent(backend.tempo),
    transpose: backend.transpose,
    countdown: backend.countdown,
    countdown_seconds: backend.countdown_seconds,
    auto_focus_sober: backend.auto_focus_sober,
    release_pedal_on_start: backend.release_pedal_on_start,
    use_88_key_layout: backend.use_88_key_layout,
    pedal_style: backend.pedal_style,
    pedal_curve_on: backend.pedal_curve_on,
    pedal_curve_off: backend.pedal_curve_off,
    debug_mode: backend.debug_mode,
    simulate_hands: backend.simulate_hands,
    hands_from_tracks: backend.hands_from_tracks,
    enable_chord_roll: backend.enable_chord_roll,
    random_accuracy: backend.random_accuracy,
    timing_variance_min: backend.timing_variance_min,
    articulation_min: fractionToPercent(backend.articulation_min),
    velocity_variance_min: backend.velocity_variance_min,
    vary_timing: backend.vary_timing,
    timing_variance: backend.timing_variance,
    vary_articulation: backend.vary_articulation,
    articulation: fractionToPercent(backend.articulation),
    vary_chord_release: backend.vary_chord_release,
    chord_release: fractionToPercent(backend.chord_release),
    chord_release_min: fractionToPercent(backend.chord_release_min),
    enable_drift_correction: backend.enable_drift_correction,
    drift_decay_factor: fractionToPercent(backend.drift_decay_factor),
    enable_mistakes: backend.enable_mistakes,
    mistake_chance: backend.mistake_chance,
    vary_tempo: backend.vary_tempo,
    tempo_vary_min: backend.tempo_vary_min,
    tempo_vary_max: backend.tempo_vary_max,
    mistake_speed: backend.mistake_speed,
    mistake_repeat: backend.mistake_repeat,
    mistake_hands: backend.mistake_hands,
    mistake_skip: backend.mistake_skip,
    mistake_reach: backend.mistake_reach,
    vary_velocity: backend.vary_velocity,
    velocity_variance: backend.velocity_variance,
    velocity_smoothness: backend.velocity_smoothness,
    melody_accent: backend.melody_accent,
    left_hand_softness: backend.left_hand_softness,
    rush_accent: backend.rush_accent,
    enable_tempo_sway: backend.enable_tempo_sway,
    tempo_sway_intensity: backend.tempo_sway_intensity,
    invert_tempo_sway: backend.invert_tempo_sway,
    use_midi_pedal: backend.use_midi_pedal,
    pedal_before_humanize: backend.pedal_before_humanize,
    velocity_keys: backend.velocity_keys,
    live_delay: backend.live_delay,
    live_delay_beats: backend.live_delay_beats,
    live_delay_repeats: backend.live_delay_repeats,
    live_delay_bpm: backend.live_delay_bpm,
    velocity_curve: backend.velocity_curve,
    midi_connect: backend.midi_connect,
    velocity_scale: backend.velocity_scale,
    velocity_min: backend.velocity_min,
    velocity_max: backend.velocity_max,
  };
}
