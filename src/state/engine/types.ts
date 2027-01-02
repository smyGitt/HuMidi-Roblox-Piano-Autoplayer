import type { BackendNote, MeasureBoundary, TempoEvent, TimeSignatureEvent, TrackSummary } from "../../lib/tauri";
import type { HandRole } from "../../dialogs/TrackSelectionDialog";
import type { TrackPart } from "../../pages/playback/LoadedParts";
import type { PedalAiStats } from "../../pages/playback/PedalAiCard";
import type { PedalConfidence } from "../../lib/pedalPreview";
import type { ThresholdCurves } from "../../lib/thresholdCurve";
import { DEFAULT_CONFIG } from "../../pages/playback/types";
import type { PlaybackClock } from "../playbackClock";
import type { LiveKeys } from "../liveKeys";

export interface PlaybackEngineValue {
  fileName: string;
  midiFilePath: string;
  tracks: TrackSummary[];
  parts: TrackPart[];
  originalBpm: number;
  /** Sustain pedal presses written in the loaded MIDI file. */
  midiPedals: number;
  totalDuration: number;
  finalNotes: BackendNote[];
  playedNotes: BackendNote[];
  echoNotes: BackendNote[];
  tempoEvents: TempoEvent[];
  timeSignatures: TimeSignatureEvent[];
  measureBoundaries: MeasureBoundary[];
  hasCompiledNotes: boolean;
  hasCompiledPedal: boolean;
  isGeneratingPedal: boolean;
  pedalIntervals: [number, number][];
  aiCurves: ThresholdCurves | null;
  pedalConfidence: PedalConfidence | null;
  configDirty: boolean;
  defaultAiCurves: ThresholdCurves | null;
  aiStats: PedalAiStats | null;
  isPlaying: boolean;
  isPaused: boolean;
  clock: PlaybackClock;
  liveKeys: LiveKeys;
  saveDirConfigured: boolean;

  /** Loads a single picked file; several are handed back to be queued. */
  openFileBrowser: () => Promise<string[]>;
  playPrepared: (path: string, start: boolean) => Promise<void>;
  loadFile: (path: string, name: string) => Promise<void>;
  applyConfigChanges: () => Promise<void>;
  discardConfigChanges: () => void;
  confirmTrackSelection: (selection: { index: number; role: HandRole }[]) => Promise<void>;
  generatePedal: () => Promise<void>;
  play: () => Promise<void>;
  togglePause: () => Promise<void>;
  stop: () => Promise<void>;
  seek: (time: number) => Promise<void>;
  isSaving: boolean;
  saveCount: number;
  save: (name?: string) => Promise<SaveResult>;
  resumeSave: (filepath: string, label: string) => Promise<void>;
  loadSaveForEditing: (filepath: string, label: string) => Promise<void>;
  loadError: string | null;
  dismissLoadError: () => void;
  playbackError: string | null;
  dismissPlaybackError: () => void;
  playTranslatedSheet: (sheetText: string, bpm: number) => Promise<void>;
  clearSong: () => Promise<void>;
  blockedInput: string | null;
  dismissBlockedInput: () => void;
  legacyThresholdNotice: boolean;
  dismissLegacyThresholdNotice: () => void;
}

export type SaveResult = { path: string } | { error: string };

export const NO_AI_CURVES = {
  pedal_curve_on: DEFAULT_CONFIG.pedal_curve_on,
  pedal_curve_off: DEFAULT_CONFIG.pedal_curve_off,
};
