import { invoke } from "@tauri-apps/api/core";
import { getVersion } from "@tauri-apps/api/app";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import type { VelocityShape } from "./velocity";
import type { PlaybackConfig } from "../pages/playback/types";
import type { ThresholdNode } from "./thresholdCurve";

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
  vary_timing: boolean;
  timing_variance: number;
  vary_articulation: boolean;
  articulation: number;
  enable_drift_correction: boolean;
  drift_decay_factor: number;
  enable_mistakes: boolean;
  mistake_chance: number;
  enable_tempo_sway: boolean;
  tempo_sway_intensity: number;
  invert_tempo_sway: boolean;
  use_midi_pedal: boolean;
  use_ai_pedal: boolean;
  pedal_before_humanize: boolean;
  velocity_keys: boolean;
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
    vary_timing: config.vary_timing,
    timing_variance: config.timing_variance,
    vary_articulation: config.vary_articulation,
    articulation: config.articulation / 100,
    enable_drift_correction: config.enable_drift_correction,
    drift_decay_factor: config.drift_decay_factor / 100,
    enable_mistakes: config.enable_mistakes,
    mistake_chance: config.mistake_chance,
    enable_tempo_sway: config.enable_tempo_sway,
    tempo_sway_intensity: config.tempo_sway_intensity,
    invert_tempo_sway: config.invert_tempo_sway,
    use_midi_pedal: config.use_midi_pedal,
    use_ai_pedal: false,
    pedal_before_humanize: config.pedal_before_humanize,
    velocity_keys: config.velocity_keys,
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
    vary_timing: backend.vary_timing,
    timing_variance: backend.timing_variance,
    vary_articulation: backend.vary_articulation,
    articulation: fractionToPercent(backend.articulation),
    enable_drift_correction: backend.enable_drift_correction,
    drift_decay_factor: fractionToPercent(backend.drift_decay_factor),
    enable_mistakes: backend.enable_mistakes,
    mistake_chance: backend.mistake_chance,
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
    velocity_curve: backend.velocity_curve,
    midi_connect: backend.midi_connect,
    velocity_scale: backend.velocity_scale,
    velocity_min: backend.velocity_min,
    velocity_max: backend.velocity_max,
  };
}

export interface BackendNote {
  id: number;
  pitch: number;
  velocity: number;
  start_time: number;
  duration: number;
  hand: string;
  original_track_index: number;
  channel: number;
}

export interface TrackSummary {
  index: number;
  name: string;
  note_count: number;
  instrument_name: string;
  is_drum: boolean;
}

export interface ParsedMidiStructure {
  tracks: TrackSummary[];
  initial_bpm: number;
  midi_pedals: number;
}

export interface SaveSummary {
  path: string;
  filename: string;
  song_name: string;
  created: string;
  last_accessed: string;
  track_count: number;
  note_count: number;
  pedal_count: number;
  tempo: number;
  pedal_style: string;
  use_88_key_layout: boolean;
  humanization: string[];
}

export type TempoEvent = [number, number];
export type TimeSignatureEvent = [number, number, number];
export type MeasureBoundary = [number, number];

export interface ResumedSession {
  final_notes: BackendNote[];
  played_notes: BackendNote[];
  total_dur: number;
  tempo_events: TempoEvent[];
  time_signatures: TimeSignatureEvent[];
  measure_boundaries: MeasureBoundary[];
  track_count: number;
  pedal_count: number;
  pedal_intervals: [number, number][];
  pedal_curve_on: ThresholdNode[];
  pedal_curve_off: ThresholdNode[];
  legacy_pedal_thresholds: boolean;
}

export interface TimelineData {
  final_notes: BackendNote[];
  played_notes: BackendNote[];
  total_dur: number;
  tempo_events: TempoEvent[];
  time_signatures: TimeSignatureEvent[];
  measure_boundaries: MeasureBoundary[];
}

export interface PedalData {
  pedal_intervals: [number, number][];
  curve_on: ThresholdNode[];
  curve_off: ThresholdNode[];
  confidence: number[];
  confidence_fps: number;
}

export type SelectedTrackInfo = [number, string];

export function isTauri(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export async function parseMidiStructure(filepath: string): Promise<ParsedMidiStructure> {
  return invoke("parse_midi_structure", { filepath });
}

export async function compileNotes(
  config: PlaybackConfig,
  midiFile: string,
  selectedTracksInfo: SelectedTrackInfo[],
): Promise<TimelineData> {
  return invoke("compile_notes", {
    config: toBackendConfig(config, midiFile),
    selectedTracksInfo,
  });
}

export async function compileNotesFromSheet(
  config: PlaybackConfig,
  sheetText: string,
  bpm: number,
): Promise<TimelineData> {
  return invoke("compile_notes_from_sheet", {
    config: toBackendConfig(config, ""),
    sheetText,
    bpm,
  });
}

export async function compilePedal(config: PlaybackConfig, midiFile: string): Promise<PedalData> {
  return invoke("compile_pedal", { config: toBackendConfig(config, midiFile) });
}

export async function compilePedalAndPlay(config: PlaybackConfig, midiFile: string): Promise<PedalData> {
  return invoke("compile_pedal_and_play", { config: toBackendConfig(config, midiFile) });
}

export interface PreparedSong {
  tracks: TrackSummary[];
  initial_bpm: number;
  midi_pedals: number;
  selected_tracks_info: SelectedTrackInfo[];
  timeline: TimelineData;
  pedal: PedalData;
}

export async function prepareSong(config: PlaybackConfig, midiFile: string): Promise<void> {
  return invoke("prepare_song", { config: toBackendConfig(config, midiFile) });
}

export async function loadPreparedSong(config: PlaybackConfig, midiFile: string): Promise<PreparedSong> {
  return invoke("load_prepared_song", { config: toBackendConfig(config, midiFile) });
}

export async function listMidiFiles(dir: string): Promise<string[]> {
  return invoke("list_midi_files", { dir });
}

export const BLOCKED_INPUT_PREFIX = "Blocked unsafe input: ";

export function blockedInputMessage(error: unknown): string | null {
  const text = String(error);
  const start = text.indexOf(BLOCKED_INPUT_PREFIX);
  return start === -1 ? null : text.slice(start);
}

export async function startPlayback(config: PlaybackConfig, midiFile: string, startTime: number): Promise<void> {
  return invoke("start_playback", { config: toBackendConfig(config, midiFile), startTime });
}

export async function midiDurations(files: string[]): Promise<(number | null)[]> {
  return invoke("midi_durations", { files });
}

export async function addToFolder(files: string[], folder: string): Promise<number> {
  return invoke("add_to_folder", { files, folder });
}

export async function focusSober(): Promise<void> {
  return invoke("focus_sober");
}

export async function refreshSoberFocus(): Promise<void> {
  return invoke("refresh_sober_focus");
}

export async function togglePause(): Promise<void> {
  return invoke("toggle_pause");
}

export async function setVelocity(shape: VelocityShape): Promise<void> {
  return invoke("set_velocity", {
    curve: shape.velocity_curve,
    scale: shape.velocity_scale,
    min: shape.velocity_min,
    max: shape.velocity_max,
  });
}

export async function sheetMusicXml(midiPath: string): Promise<string> {
  return invoke("sheet_musicxml", { midiPath });
}

export async function stopPlayback(): Promise<void> {
  return invoke("stop_playback");
}

export async function clearLoadedSong(): Promise<void> {
  return invoke("clear_loaded_song");
}

export async function seekPlayback(targetTime: number): Promise<void> {
  return invoke("seek_playback", { targetTime });
}

export async function setSaveDir(path: string): Promise<void> {
  return invoke("set_save_dir", { path });
}

export async function getSaveDir(): Promise<string> {
  return invoke("get_save_dir");
}

export async function setMidiDir(path: string): Promise<void> {
  return invoke("set_midi_dir", { path });
}

export async function getMidiDir(): Promise<string> {
  return invoke("get_midi_dir");
}

export async function loadAppConfig(): Promise<Record<string, unknown>> {
  return invoke("load_app_config");
}

export async function saveAppConfig(patch: Record<string, unknown>): Promise<void> {
  return invoke("save_app_config", { patch });
}

export interface CustomThemeColors {
  name: string;
  bg_primary: string;
  bg_surface: string;
  bg_input: string;
  text_primary: string;
  text_muted: string;
  border: string;
  accent: string;
  accent_play: string;
  accent_stop: string;
  pedal_color: string;
  accent_loaded: string;
  knob_color: string;
  viz_note_left: string;
  viz_note_right: string;
  viz_note_other: string;
  viz_progress_line: string;
  viz_measure_line: string;
  viz_key_white: string;
  viz_key_black: string;
  viz_key_pressed: string;
  image?: string;
  image_scale?: number;
  image_x?: number;
  image_y?: number;
  builtin: boolean;
}

export async function getThemesFile(): Promise<string> {
  return invoke("get_themes_file");
}

export async function setThemesDir(path: string): Promise<string> {
  return invoke("set_themes_dir", { path });
}

export async function getActiveThemeName(): Promise<string | null> {
  return invoke("get_active_theme_name");
}

export async function setActiveThemeName(name: string): Promise<void> {
  return invoke("set_active_theme_name", { name });
}

export async function getCustomThemes(): Promise<CustomThemeColors[]> {
  return invoke("get_custom_themes");
}

export async function saveCustomTheme(theme: CustomThemeColors): Promise<void> {
  return invoke("save_custom_theme", { theme });
}

export async function deleteCustomTheme(name: string): Promise<void> {
  return invoke("delete_custom_theme", { name });
}

export async function exportThemeFile(path: string, theme: CustomThemeColors): Promise<void> {
  return invoke("export_theme_file", { path, theme });
}

export async function writeTextFile(path: string, contents: string): Promise<void> {
  return invoke("write_text_file", { path, contents });
}

export async function readImageDataUrl(path: string): Promise<string> {
  return invoke("read_image_data_url", { path });
}

export async function importThemeFile(path: string): Promise<CustomThemeColors> {
  return invoke("import_theme_file", { path });
}

export async function savePlayback(
  config: PlaybackConfig,
  midiFile: string,
  selectedTracksInfo: SelectedTrackInfo[],
  originalFilename: string,
  saveName: string,
): Promise<string> {
  return invoke("save_playback", {
    config: toBackendConfig(config, midiFile),
    selectedTracksInfo,
    originalFilename,
    saveName,
  });
}

export async function checkSaveName(name: string): Promise<string> {
  return invoke("check_save_name", { name });
}

export async function loadSaveFile(filepath: string): Promise<unknown> {
  return invoke("load_save_file", { filepath });
}

export interface EditTrack {
  index: number;
  role: string;
  name: string;
  note_count: number;
}

export interface SaveEditPlan {
  midi_file: string;
  settings: BackendPlaybackConfig;
  tracks: EditTrack[];
  legacy_pedal_thresholds: boolean;
}

export async function loadSaveForEdit(filepath: string): Promise<SaveEditPlan> {
  return invoke("load_save_for_edit", { filepath });
}

export async function listSaves(dir: string): Promise<SaveSummary[]> {
  return invoke("list_saves", { dir });
}

export async function resumeFromSave(filepath: string): Promise<ResumedSession> {
  return invoke("resume_from_save", { filepath });
}

export async function renameSave(filepath: string, newName: string): Promise<string> {
  return invoke("rename_save", { filepath, newName });
}

export async function deleteSave(filepath: string): Promise<void> {
  return invoke("delete_save", { filepath });
}

export async function translateSheetToNotes(
  sheetText: string,
  bpm: number,
  use88KeyLayout: boolean,
): Promise<BackendNote[]> {
  return invoke("translate_sheet_to_notes", { sheetText, bpm, use88KeyLayout });
}

export async function notesToSheet(
  notes: BackendNote[],
  use88KeyLayout: boolean,
  tempoEvents: TempoEvent[],
  timeSignatures: TimeSignatureEvent[],
): Promise<string> {
  return invoke("notes_to_sheet", { notes, use88KeyLayout, tempoEvents, timeSignatures });
}

export async function startBinding(): Promise<void> {
  return invoke("start_binding");
}

export async function startSaveBinding(): Promise<void> {
  return invoke("start_save_binding");
}

export async function forwardKey(code: string, pressed: boolean): Promise<void> {
  return invoke("forward_key", { code, pressed });
}

export async function getHotkeys(): Promise<[string, string]> {
  return invoke("get_hotkeys");
}

export type HotkeyAction = "rewind" | "skip" | "velocity_down" | "velocity_up" | "tempo_down" | "tempo_up" | "prev_song" | "next_song";

/** Order matches HotkeyAction::ALL in hotkey_manager.rs. */
export const HOTKEY_ACTIONS: { id: HotkeyAction; title: string; fallback: string }[] = [
  { id: "rewind", title: "Rewind 5 seconds", fallback: "F7" },
  { id: "skip", title: "Skip 5 seconds", fallback: "F8" },
  { id: "velocity_down", title: "Velocity volume down", fallback: "F9" },
  { id: "velocity_up", title: "Velocity volume up", fallback: "F10" },
  { id: "tempo_down", title: "Tempo down 5%", fallback: "F3" },
  { id: "tempo_up", title: "Tempo up 5%", fallback: "F4" },
  { id: "prev_song", title: "Previous song in playlist", fallback: "F1" },
  { id: "next_song", title: "Next song in playlist", fallback: "F2" },
];

export async function setSpeed(speed: number): Promise<void> {
  return invoke("set_speed", { speed });
}

export async function showOsd(icon: string, text: string): Promise<void> {
  return invoke("show_osd", { icon, text });
}

export async function getActionHotkeys(): Promise<string[]> {
  return invoke("get_action_hotkeys");
}

export async function startActionBinding(action: HotkeyAction): Promise<void> {
  return invoke("start_action_binding", { action });
}

export type UpdateCheckOutcome =
  | { status: "update_available"; tag: string; url: string }
  | { status: "no_update" }
  | { status: "indeterminate" };

export async function checkForUpdatesNow(): Promise<UpdateCheckOutcome> {
  return invoke("check_for_updates_now");
}

export async function getAppVersion(): Promise<string> {
  return getVersion();
}

export type PlayerEventMap = {
  status_updated: string;
  progress_updated: number;
  playback_finished: null;
  visualizer_updated: number[];
  pedal_updated: boolean;
  auto_paused: null;
  error_occurred: string;
  section_changed: number;
  playback_started: null;
  hotkey_bound_updated: string;
  hotkey_bound_save_updated: string;
  hotkey_toggle_requested: null;
  hotkey_save_requested: null;
  hotkey_action_bound: [HotkeyAction, string];
  hotkey_action_requested: HotkeyAction;
  "update-available": { tag: string; url: string; currentVersion: string };
};

export function onEvent<K extends keyof PlayerEventMap>(
  name: K,
  handler: (payload: PlayerEventMap[K]) => void,
): Promise<UnlistenFn> {
  return listen<PlayerEventMap[K]>(name, (e) => handler(e.payload));
}
