import { invoke } from "@tauri-apps/api/core";
import type { PlaybackConfig } from "../../pages/playback/types";
import type { ThresholdNode } from "../thresholdCurve";
import { type BackendPlaybackConfig, toBackendConfig } from "./config";
import { type BackendNote, type TempoEvent, type TimeSignatureEvent, type MeasureBoundary, type SelectedTrackInfo } from "./types";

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
