import type { ThresholdNode } from "../thresholdCurve";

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

export type TempoEvent = [number, number];

export type TimeSignatureEvent = [number, number, number];

export type MeasureBoundary = [number, number];

export interface TimelineData {
  final_notes: BackendNote[];
  played_notes: BackendNote[];
  echo_notes?: BackendNote[];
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
