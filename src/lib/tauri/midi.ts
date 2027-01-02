import { invoke } from "@tauri-apps/api/core";
import type { PlaybackConfig } from "../../pages/playback/types";
import { toBackendConfig } from "./config";
import { type BackendNote, type TrackSummary, type ParsedMidiStructure, type TempoEvent, type TimeSignatureEvent, type TimelineData, type PedalData, type SelectedTrackInfo } from "./types";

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

export async function midiDurations(files: string[]): Promise<(number | null)[]> {
  return invoke("midi_durations", { files });
}

export async function setLiveMidi(config: unknown, device: string, send: boolean): Promise<void> {
  return invoke("set_live_midi", { config, device: device || null, send });
}

export async function listMidiInputs(): Promise<string[]> {
  return invoke("list_midi_inputs");
}

export async function setLiveEcho(config: unknown): Promise<void> {
  return invoke("set_live_echo", { config });
}

export async function libraryDir(): Promise<string> {
  return invoke("library_dir");
}

export async function importSong(file: string, playlist: string): Promise<string> {
  return invoke("import_song", { file, playlist });
}

export async function discardSong(file: string): Promise<boolean> {
  return invoke("discard_song", { file });
}

export async function checkSongs(files: string[]): Promise<("missing" | "corrupt" | null)[]> {
  return invoke("check_songs", { files });
}

export async function addToFolder(files: string[], folder: string): Promise<number> {
  return invoke("add_to_folder", { files, folder });
}

export async function setPrepareLimit(limit: number): Promise<void> {
  return invoke("set_prepare_limit", { limit });
}

export async function sheetMusicXml(midiPath: string): Promise<string> {
  return invoke("sheet_musicxml", { midiPath });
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
