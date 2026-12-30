import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { formatTime } from "../components/TransportBar";
import { usePlaybackConfig } from "./PlaybackConfigContext";
import { useLog } from "./LogContext";
import {
  isTauri,
  onEvent,
  parseMidiStructure,
  compileNotes as invokeCompileNotes,
  compileNotesFromSheet as invokeCompileNotesFromSheet,
  compilePedal as invokeCompilePedal,
  startPlayback as invokeStartPlayback,
  togglePause as invokeTogglePause,
  focusSober as invokeFocusSober,
  refreshSoberFocus as invokeRefreshSoberFocus,
  stopPlayback as invokeStopPlayback,
  setVelocity as invokeSetVelocity,
  type HotkeyAction,
  showOsd,
  loadPreparedSong,
  setSpeed as invokeSetSpeed,
  seekPlayback as invokeSeekPlayback,
  clearLoadedSong as invokeClearLoadedSong,
  savePlayback as invokeSavePlayback,
  resumeFromSave as invokeResumeFromSave,
  loadSaveForEdit as invokeLoadSaveForEdit,
  fromBackendConfig,
  getSaveDir,
  getMidiDir,
  blockedInputMessage,
  type TrackSummary,
  type SelectedTrackInfo,
  type ParsedMidiStructure,
  type SaveEditPlan,
  type PedalData,
  type BackendNote,
  type TempoEvent,
  type TimeSignatureEvent,
  type MeasureBoundary,
} from "../lib/tauri";
import { defaultSaveName } from "../lib/saveName";
import { activePitchesAt, buildNoteTimeline, pedalActiveAt } from "../lib/noteTimeline";
import type { HandRole } from "../dialogs/TrackSelectionDialog";
import type { TrackPart } from "../pages/playback/LoadedParts";
import type { PedalAiStats } from "../pages/playback/PedalAiCard";
import { PlaybackClock } from "./playbackClock";
import { LiveKeys } from "./liveKeys";
import { PREVIEW_CONFIDENCE, PREVIEW_CURVES, PREVIEW_SONG } from "./previewSong";
import type { PedalConfidence } from "../lib/pedalPreview";
import { hasCurves, type ThresholdCurves } from "../lib/thresholdCurve";
import { DEFAULT_CONFIG, type PlaybackConfig } from "../pages/playback/types";
import { NOTES_CONFIG_KEYS, PEDAL_CONFIG_KEYS, configDiffers, pickConfig } from "../pages/playback/compileConfig";

interface PlaybackEngineValue {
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

const PlaybackEngineContext = createContext<PlaybackEngineValue | null>(null);

function fileNameFromPath(path: string): string {
  return path.split(/[\\/]/).pop() ?? path;
}

function toTrackPart(name: string, noteCount: number, role: string): TrackPart {
  const roleLabel = role === "Auto-Detect" ? "Auto" : role === "Left Hand" ? "Left" : "Right";
  return { name, meta: `♩ ${noteCount} · ${roleLabel}` };
}

function formatSnapshotDuration(totalDur: number): string {
  const minutes = Math.floor(totalDur / 60);
  const seconds = Math.floor(totalDur % 60);
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

const SEEK_STEP_SECONDS = 5;
const VOLUME_STEP = 10;
const TEMPO_STEP = 5;

function statsFromIntervals(intervals: [number, number][], totalDuration: number): PedalAiStats | null {
  if (intervals.length === 0) return null;
  const durations = intervals.map(([s, e]) => e - s);
  const avgDur = durations.reduce((a, b) => a + b, 0) / durations.length;
  return {
    avgDur,
    minDur: Math.min(...durations),
    maxDur: Math.max(...durations),
    pressesPerMin: totalDuration > 0 ? (intervals.length / totalDuration) * 60 : 0,
  };
}

export function PlaybackEngineProvider({ children }: { children: ReactNode }) {
  const { config, updateConfig, configFor, setSongPath } = usePlaybackConfig();
  const { appendLog, updateSnapshot, clearSnapshot } = useLog();

  const [fileName, setFileName] = useState("");
  const [midiFilePath, setMidiFilePath] = useState("");
  const [tracks, setTracks] = useState<TrackSummary[]>([]);
  const [parts, setParts] = useState<TrackPart[]>([]);
  const [selectedTracksInfo, setSelectedTracksInfo] = useState<SelectedTrackInfo[]>([]);
  const [originalBpm, setOriginalBpm] = useState(0);
  const [midiPedals, setMidiPedals] = useState(0);
  const [totalDuration, setTotalDuration] = useState(0);
  const [finalNotes, setFinalNotes] = useState<BackendNote[]>([]);
  const [playedNotes, setPlayedNotes] = useState<BackendNote[]>([]);
  const [tempoEvents, setTempoEvents] = useState<TempoEvent[]>([]);
  const [timeSignatures, setTimeSignatures] = useState<TimeSignatureEvent[]>([]);
  const [measureBoundaries, setMeasureBoundaries] = useState<MeasureBoundary[]>([]);
  const [hasCompiledNotes, setHasCompiledNotes] = useState(false);
  const [hasCompiledPedal, setHasCompiledPedal] = useState(false);
  const [isGeneratingPedal, setIsGeneratingPedal] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [blockedInput, setBlockedInput] = useState<string | null>(null);
  const [legacyThresholdNotice, setLegacyThresholdNotice] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [playbackError, setPlaybackError] = useState<string | null>(null);
  const [saveCount, setSaveCount] = useState(0);
  const [pedalIntervals, setPedalIntervals] = useState<[number, number][]>([]);
  const [aiCurves, setAiCurves] = useState<ThresholdCurves | null>(null);
  const [pedalConfidence, setPedalConfidence] = useState<PedalConfidence | null>(null);
  const [compiledNotesConfig, setCompiledNotesConfig] = useState<Partial<PlaybackConfig> | null>(null);
  const [compiledPedalConfig, setCompiledPedalConfig] = useState<Partial<PlaybackConfig> | null>(null);
  const [defaultAiCurves, setDefaultAiCurves] = useState<ThresholdCurves | null>(null);
  const defaultAiCurvesRef = useRef(defaultAiCurves);
  defaultAiCurvesRef.current = defaultAiCurves;
  const [isPlaying, setIsPlaying] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [clock] = useState(() => new PlaybackClock({ selfTimed: !isTauri() }));
  const [liveKeys] = useState(() => new LiveKeys());
  const [saveDirConfigured, setSaveDirConfigured] = useState(false);
  const running = isPlaying && !isPaused;

  // Clearing, resuming a save and sheet playback all leave no file behind.
  useEffect(() => setSongPath(midiFilePath), [midiFilePath, setSongPath]);

  const configRef = useRef(config);
  configRef.current = config;
  const midiFilePathRef = useRef(midiFilePath);
  midiFilePathRef.current = midiFilePath;
  const hotkeyActionRef = useRef<(action: HotkeyAction) => void>(() => {});
  // Live tempo in percent of what the song was compiled at. Not saved.
  const speedRef = useRef(100);
  const applySpeed = (percent: number) => {
    speedRef.current = percent;
    clock.setRate(percent / 100);
    if (isTauri()) void invokeSetSpeed(percent / 100);
  };
  // Hotkeys are pressed while the game has focus, so the feedback goes to the desktop.
  const notify = (icon: string, text: string) => {
    void showOsd(icon, text).catch((err) => appendLog(`Error: ${String(err)}`));
  };
  hotkeyActionRef.current = (action) => {
    // Handled by the playlist.
    if (action === "prev_song" || action === "next_song") return;
    if (action === "rewind" || action === "skip") {
      if (!hasCompiledNotes) return;
      const step = action === "rewind" ? -SEEK_STEP_SECONDS : SEEK_STEP_SECONDS;
      const from = clock.time();
      const to = Math.min(Math.max(from + step, 0), totalDuration);
      void seek(to);
      const moved = Math.round(Math.abs(to - from));
      notify(
        step < 0 ? "media-seek-backward" : "media-seek-forward",
        `${step < 0 ? "-" : "+"}${moved}s  ·  ${formatTime(to)} / ${formatTime(totalDuration)}`,
      );
      return;
    }
    if (action === "tempo_down" || action === "tempo_up") {
      const change = action === "tempo_down" ? -TEMPO_STEP : TEMPO_STEP;
      const speed = Math.min(Math.max(speedRef.current + change, 50), 200);
      applySpeed(speed);
      const bpm = Math.round((originalBpm * config.tempo * speed) / 10_000);
      const text = bpm > 0 ? `Tempo ${speed}%  ·  ${bpm} BPM` : `Tempo ${speed}%`;
      appendLog(text);
      notify(change < 0 ? "media-seek-backward" : "media-seek-forward", text);
      return;
    }
    if (!config.midi_connect && !config.velocity_keys) {
      notify("dialog-information", "Velocity is off: enable MIDI Connect Output");
      return;
    }
    const step = action === "velocity_down" ? -VOLUME_STEP : VOLUME_STEP;
    const volume = Math.min(Math.max(config.velocity_scale + step, 10), 150);
    updateConfig({ velocity_scale: volume });
    appendLog(`Velocity volume ${volume}%`);
    const cap = config.velocity_max < 127 ? `  ·  max ${config.velocity_max}` : "";
    notify(step < 0 ? "audio-volume-low" : "audio-volume-high", `Velocity ${volume}%${cap}`);
  };
  const updateConfigRef = useRef(updateConfig);
  updateConfigRef.current = updateConfig;
  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;
  const isGeneratingPedalRef = useRef(false);
  const atEndRef = useRef(false);
  const isSavingRef = useRef(false);
  const songVersionRef = useRef(0);
  const playRef = useRef(play);
  playRef.current = play;
  const stopRef = useRef(stop);
  stopRef.current = stop;
  // After a pause, stop or the end of a song, so that Sober accepts text again.
  // The wait lets the last key releases arrive, and skipping to another song
  // starts playing again within it.
  const needsRefocusRef = useRef(false);
  useEffect(() => {
    if (running) {
      needsRefocusRef.current = true;
      return;
    }
    if (!needsRefocusRef.current) return;
    const timer = setTimeout(() => {
      needsRefocusRef.current = false;
      if (!isTauri() || !configRef.current.auto_focus_sober) return;
      void invokeRefreshSoberFocus().catch((e) => appendLog(`Could not refocus Sober: ${String(e)}`));
    }, 400);
    return () => clearTimeout(timer);
  }, [running]);

  const togglePauseRef = useRef(togglePause);
  togglePauseRef.current = togglePause;
  const saveRef = useRef(save);
  saveRef.current = save;

  useEffect(() => {
    if (!isTauri()) return;
    getSaveDir()
      .then((dir) => setSaveDirConfigured(!!dir))
      .catch(() => {});
  }, []);

  const { velocity_curve, velocity_scale, velocity_min, velocity_max } = config;
  // Push velocity changes to a song that is already playing or paused.
  useEffect(() => {
    if (!isTauri()) return;
    invokeSetVelocity({ velocity_curve, velocity_scale, velocity_min, velocity_max })?.catch((e) =>
      appendLog(`Failed to update velocity: ${String(e)}`),
    );
  }, [velocity_curve, velocity_scale, velocity_min, velocity_max]);

  useEffect(() => {
    clock.setRunning(running);
  }, [clock, running]);

  useEffect(() => {
    clock.setDuration(totalDuration);
  }, [clock, totalDuration]);

  const previewTimeline = useMemo(() => buildNoteTimeline(playedNotes), [playedNotes]);

  useEffect(() => {
    if (isTauri()) return;
    if (!running) {
      liveKeys.clear();
      return;
    }
    const simulateKeys = () => {
      const time = clock.time();
      liveKeys.setPitches(activePitchesAt(previewTimeline, time));
      liveKeys.setPedal(pedalActiveAt(pedalIntervals, time));
    };
    simulateKeys();
    return clock.subscribe(simulateKeys);
  }, [clock, liveKeys, running, previewTimeline, pedalIntervals]);

  useEffect(() => {
    if (!isTauri()) return;
    const unlisten: Promise<() => void>[] = [
      onEvent("status_updated", (msg) => appendLog(msg)),
      onEvent("progress_updated", (t) => clock.report(t)),
      onEvent("playback_finished", () => {
        atEndRef.current = false;
        setIsPlaying(false);
        setIsPaused(false);
        appendLog("Playback finished");
      }),
      onEvent("visualizer_updated", (pitches) => liveKeys.setPitches(pitches)),
      onEvent("pedal_updated", (active) => liveKeys.setPedal(active)),
      onEvent("auto_paused", () => {
        atEndRef.current = true;
        setIsPaused(true);
      }),
      onEvent("error_occurred", (msg) => appendLog(`Error: ${msg}`)),
      onEvent("playback_started", () => {
        // Each playback thread starts at 100%.
        if (speedRef.current !== 100) void invokeSetSpeed(speedRef.current / 100);
        atEndRef.current = false;
        setIsPlaying(true);
      }),
      onEvent("hotkey_toggle_requested", () => {
        void (isPlayingRef.current ? togglePauseRef.current() : playRef.current());
      }),
      onEvent("hotkey_action_requested", (action) => {
        hotkeyActionRef.current(action);
      }),
      onEvent("hotkey_save_requested", () => {
        void saveRef.current();
      }),
    ];
    return () => {
      unlisten.forEach((p) => p.then((fn) => fn()));
    };
  }, [appendLog, clock, liveKeys]);

  const beginSong = useCallback((path: string, name: string): number => {
    const version = ++songVersionRef.current;
    speedRef.current = 100;
    clock.setRate(1);
    setMidiFilePath(path);
    midiFilePathRef.current = path;
    setSongPath(path);
    setFileName(name);
    setHasCompiledNotes(false);
    setHasCompiledPedal(false);
    setPedalIntervals([]);
    setAiCurves(null);
    setPedalConfidence(null);
    setCompiledNotesConfig(null);
    setCompiledPedalConfig(null);
    setDefaultAiCurves(null);
    updateConfigRef.current(NO_AI_CURVES);
    setParts([]);
    setSelectedTracksInfo([]);
    setFinalNotes([]);
    setPlayedNotes([]);
    setTempoEvents([]);
    setTimeSignatures([]);
    setMeasureBoundaries([]);
    setOriginalBpm(0);
    setMidiPedals(0);
    appendLog(`Loading ${name}`);
    clearSnapshot();
    updateSnapshot({ file: name, source: "MIDI file" });
    return version;
  }, [appendLog, setSongPath]);

  const loadFile = useCallback(async (path: string, name: string) => {
    if (isPlayingRef.current) await stopRef.current();
    const version = beginSong(path, name);
    if (!isTauri()) {
      setTracks([
        { index: 0, name: "Piano Right", note_count: 214, instrument_name: "Acoustic Grand Piano", is_drum: false },
        { index: 1, name: "Piano Left", note_count: 128, instrument_name: "Acoustic Grand Piano", is_drum: false },
        { index: 2, name: "Click Track", note_count: 96, instrument_name: "Drum Kit", is_drum: true },
      ]);
      setOriginalBpm(120);
      appendLog("Parsed 3 track(s) successful (preview mode, not a real MIDI parse)");
      return;
    }
    try {
      const parsed = await parseMidiStructure(path);
      if (version !== songVersionRef.current) return;
      setTracks(parsed.tracks);
      setOriginalBpm(parsed.initial_bpm);
      setMidiPedals(parsed.midi_pedals);
      updateSnapshot({ tempo: `${Math.round(parsed.initial_bpm)} BPM` });
      appendLog(`Parsed ${parsed.tracks.length} track(s) successful`);
    } catch (e) {
      if (version !== songVersionRef.current) return;
      appendLog(`Failed to parse MIDI: ${String(e)}`);
    }
  }, [appendLog, beginSong]);

  /** Loads a song that was compiled ahead of time, without the track dialog, and optionally starts it. */
  async function playPrepared(path: string, start: boolean) {
    if (!isTauri() || isGeneratingPedalRef.current) return;
    if (isPlayingRef.current) await stopRef.current();
    const name = fileNameFromPath(path);
    const version = beginSong(path, name);
    const configUsed = { ...configFor(path), ...NO_AI_CURVES };
    try {
      const song = await loadPreparedSong(configUsed, path);
      if (version !== songVersionRef.current) return;
      const { timeline, pedal, selected_tracks_info: info } = song;
      const curves: ThresholdCurves = { on: pedal.curve_on, off: pedal.curve_off };
      const curveConfig = hasCurves(curves) ? { pedal_curve_on: curves.on, pedal_curve_off: curves.off } : NO_AI_CURVES;
      const finalConfig = { ...configUsed, ...curveConfig };

      setTracks(song.tracks);
      setOriginalBpm(song.initial_bpm);
      setMidiPedals(song.midi_pedals);
      setSelectedTracksInfo(info);
      setParts(
        info.map(([index, role]) => {
          const track = song.tracks.find((t) => t.index === index)!;
          return toTrackPart(track.name, track.note_count, role);
        }),
      );
      setTotalDuration(timeline.total_dur);
      setFinalNotes(timeline.final_notes);
      setPlayedNotes(timeline.played_notes);
      setTempoEvents(timeline.tempo_events);
      setTimeSignatures(timeline.time_signatures);
      setMeasureBoundaries(timeline.measure_boundaries);
      setPedalIntervals(pedal.pedal_intervals);
      setAiCurves(hasCurves(curves) ? curves : null);
      setDefaultAiCurves(hasCurves(curves) ? curves : null);
      setPedalConfidence(
        hasCurves(curves) ? { values: pedal.confidence, fps: pedal.confidence_fps } : null,
      );
      setHasCompiledNotes(true);
      setHasCompiledPedal(true);
      setCompiledNotesConfig(pickConfig(finalConfig, NOTES_CONFIG_KEYS));
      setCompiledPedalConfig(pickConfig(finalConfig, PEDAL_CONFIG_KEYS));
      updateConfig(curveConfig);
      updateSnapshot({
        tracks: info.length,
        notes: timeline.final_notes.length,
        duration: formatSnapshotDuration(timeline.total_dur),
        tempo: `${Math.round(song.initial_bpm)} BPM`,
      });

      setIsPaused(false);
      setPlaybackError(null);
      clock.setDuration(timeline.total_dur);
      clock.jump(0);
      if (!start) return;
      try {
        await invokeStartPlayback(finalConfig, path, 0);
      } catch (e) {
        reportPlaybackStartFailure(e);
      }
    } catch (e) {
      if (version !== songVersionRef.current) return;
      appendLog(`Failed to load ${name}: ${String(e)}`);
    }
  }

  async function openFileBrowser(): Promise<string[]> {
    if (!isTauri()) {
      appendLog("File dialog unavailable outside the desktop app");
      return [];
    }
    const midiDir = await getMidiDir().catch(() => "");
    const selected = await openDialog({
      multiple: true,
      filters: [{ name: "MIDI", extensions: ["mid", "midi"] }],
      defaultPath: midiDir || undefined,
    });
    const files = !selected ? [] : Array.isArray(selected) ? selected : [selected];
    if (files.length === 1) await loadFile(files[0], fileNameFromPath(files[0]));
    return files.length > 1 ? files : [];
  }

  async function confirmTrackSelection(selection: { index: number; role: HandRole }[]) {
    const info: SelectedTrackInfo[] = selection.map((s) => [s.index, s.role]);
    setSelectedTracksInfo(info);
    setParts(
      selection.map(({ index, role }) => {
        const t = tracks.find((tr) => tr.index === index)!;
        return toTrackPart(t.name, t.note_count, role);
      }),
    );
    await compileNotesNow(info);
  }

  async function compileNotesNow(info: SelectedTrackInfo[], configOverride?: PlaybackConfig): Promise<boolean> {
    const version = songVersionRef.current;
    const configUsed = configOverride ?? configRef.current;
    if (!isTauri()) {
      setTotalDuration(PREVIEW_SONG.totalDuration);
      setFinalNotes(PREVIEW_SONG.notes);
      setPlayedNotes(PREVIEW_SONG.notes);
      setTempoEvents(PREVIEW_SONG.tempoEvents);
      setTimeSignatures([]);
      setMeasureBoundaries(PREVIEW_SONG.measureBoundaries);
      setHasCompiledNotes(true);
      setHasCompiledPedal(false);
      setCompiledNotesConfig(pickConfig(configUsed, NOTES_CONFIG_KEYS));
      setCompiledPedalConfig(null);
      setDefaultAiCurves(null);
      updateConfig(NO_AI_CURVES);
      appendLog("Notes compiled successful (preview mode)");
      return true;
    }
    try {
      const timeline = await invokeCompileNotes(configUsed, midiFilePathRef.current, info);
      if (version !== songVersionRef.current) return false;
      setTotalDuration(timeline.total_dur);
      setFinalNotes(timeline.final_notes);
      setPlayedNotes(timeline.played_notes);
      setTempoEvents(timeline.tempo_events);
      setTimeSignatures(timeline.time_signatures);
      setMeasureBoundaries(timeline.measure_boundaries);
      setHasCompiledNotes(true);
      setHasCompiledPedal(false);
      updateSnapshot({
        tracks: info.length,
        notes: timeline.final_notes.length,
        duration: formatSnapshotDuration(timeline.total_dur),
      });
      setCompiledNotesConfig(pickConfig(configUsed, NOTES_CONFIG_KEYS));
      setCompiledPedalConfig(null);
      setDefaultAiCurves(null);
      updateConfig(NO_AI_CURVES);
      appendLog("Notes compiled successful");
      return true;
    } catch (e) {
      if (version !== songVersionRef.current) return false;
      appendLog(`Failed to compile notes: ${String(e)}`);
      const blocked = blockedInputMessage(e);
      if (blocked !== null) {
        setBlockedInput(blocked);
        await clearSong();
      }
      return false;
    }
  }

  function captureDefaultCurves(curves: ThresholdCurves) {
    if (defaultAiCurvesRef.current === null) {
      setDefaultAiCurves(curves);
    }
  }

  async function generatePedal() {
    await compilePedalNow();
  }

  const notesDirty = hasCompiledNotes && configDiffers(config, compiledNotesConfig, NOTES_CONFIG_KEYS);
  const pedalDirty = hasCompiledPedal && configDiffers(config, compiledPedalConfig, PEDAL_CONFIG_KEYS);
  const configDirty = notesDirty || pedalDirty;

  async function applyConfigChanges() {
    if (isPlayingRef.current) await stop();
    if (notesDirty) {
      const compiled = await compileNotesNow(selectedTracksInfo);
      if (compiled) await compilePedalNow({ ...configRef.current, ...NO_AI_CURVES });
    } else if (pedalDirty) {
      await compilePedalNow();
    }
  }

  function discardConfigChanges() {
    updateConfig({ ...compiledNotesConfig, ...compiledPedalConfig });
  }

  async function compilePedalNow(configOverride?: PlaybackConfig): Promise<PedalData | null> {
    if (!isTauri()) {
      const previewCurves = { on: PREVIEW_CURVES.on, off: PREVIEW_CURVES.off };
      const previewCurveConfig = { pedal_curve_on: previewCurves.on, pedal_curve_off: previewCurves.off };
      setPedalIntervals(PREVIEW_SONG.pedalIntervals);
      setAiCurves(previewCurves);
      setPedalConfidence(PREVIEW_CONFIDENCE);
      setCompiledPedalConfig({ ...pickConfig(configOverride ?? configRef.current, PEDAL_CONFIG_KEYS), ...previewCurveConfig });
      captureDefaultCurves(previewCurves);
      updateConfig(previewCurveConfig);
      setHasCompiledPedal(true);
      appendLog("Pedal compiled successful (preview mode)");
      return null;
    }
    if (isGeneratingPedalRef.current) return null;
    isGeneratingPedalRef.current = true;
    setIsGeneratingPedal(true);
    try {
      const configUsed = configOverride ?? configRef.current;
      const data = await invokeCompilePedal(configUsed, midiFilePathRef.current);
      const curves: ThresholdCurves = { on: data.curve_on, off: data.curve_off };
      const hasAiCurves = hasCurves(curves);
      const curveConfig = hasAiCurves
        ? { pedal_curve_on: curves.on, pedal_curve_off: curves.off }
        : NO_AI_CURVES;
      setPedalIntervals(data.pedal_intervals);
      setAiCurves(hasAiCurves ? curves : null);
      setPedalConfidence(
        data.confidence.length > 0 ? { values: data.confidence, fps: data.confidence_fps } : null,
      );
      if (hasAiCurves) captureDefaultCurves(curves);
      setHasCompiledPedal(true);
      setCompiledPedalConfig({ ...pickConfig(configUsed, PEDAL_CONFIG_KEYS), ...curveConfig });
      if (!hasAiCurves) setDefaultAiCurves(null);
      updateConfig(curveConfig);
      updateSnapshot({ pedal: `${data.pedal_intervals.length} presses` });
      appendLog("Pedal compiled successful");
      return data;
    } catch (e) {
      appendLog(`Failed to compile pedal: ${String(e)}`);
      return null;
    } finally {
      isGeneratingPedalRef.current = false;
      setIsGeneratingPedal(false);
    }
  }

  function reportPlaybackStartFailure(e: unknown) {
    appendLog(`Failed to start playback: ${String(e)}`);
    const blocked = blockedInputMessage(e);
    if (blocked !== null) setBlockedInput(blocked);
    else setPlaybackError(String(e));
  }

  async function play() {
    if (isGeneratingPedalRef.current) return;
    setIsPaused(false);
    if (!isTauri()) {
      setIsPlaying((p) => !p);
      return;
    }
    setPlaybackError(null);
    try {
      if (!hasCompiledPedal) await generatePedal();
      await invokeStartPlayback(configRef.current, midiFilePath, clock.time());
    } catch (e) {
      reportPlaybackStartFailure(e);
    }
  }

  async function togglePause() {
    if (!isTauri()) {
      setIsPlaying((p) => !p);
      return;
    }
    if (atEndRef.current) {
      atEndRef.current = false;
      clock.jump(0);
      await invokeSeekPlayback(0);
    }
    // Resuming types again, so the game needs the focus back first.
    if (isPaused && configRef.current.auto_focus_sober) {
      await invokeFocusSober().catch((e) => appendLog(`Could not focus Sober: ${String(e)}`));
    }
    setIsPaused((p) => !p);
    await invokeTogglePause();
  }

  async function stop() {
    setIsPaused(false);
    if (!isTauri()) {
      setIsPlaying(false);
      clock.jump(0);
      return;
    }
    atEndRef.current = false;
    await invokeStopPlayback();
    clock.jump(0);
  }

  async function seek(time: number) {
    if (!isTauri()) {
      clock.jump(time);
      return;
    }
    atEndRef.current = false;
    clock.jump(time);
    await invokeSeekPlayback(time);
  }

  async function save(name?: string): Promise<SaveResult> {
    if (!isTauri()) {
      appendLog("Save unavailable outside the desktop app");
      return { error: "Save unavailable outside the desktop app" };
    }
    if (isSavingRef.current) return { error: "A save is already in progress." };
    if (isGeneratingPedalRef.current) return { error: "Pedal is still generating." };
    isSavingRef.current = true;
    setIsSaving(true);
    try {
      let saveConfig = configRef.current;
      if (!hasCompiledPedal) {
        const data = await compilePedalNow();
        if (data && data.curve_on.length > 0 && data.curve_off.length > 0) {
          saveConfig = {
            ...saveConfig,
            pedal_curve_on: data.curve_on,
            pedal_curve_off: data.curve_off,
          };
        }
      }
      const path = await invokeSavePlayback(
        saveConfig,
        midiFilePath,
        selectedTracksInfo,
        fileName,
        name ?? defaultSaveName(fileName),
      );
      appendLog(`Saved to ${path}`);
      setSaveCount((c) => c + 1);
      return { path };
    } catch (e) {
      appendLog(`Failed to save: ${String(e)}`);
      return { error: String(e) };
    } finally {
      isSavingRef.current = false;
      setIsSaving(false);
    }
  }

  async function resumeSave(filepath: string, label: string) {
    if (!isTauri()) {
      appendLog("Resume unavailable outside the desktop app");
      return;
    }
    if (isPlayingRef.current) await stop();
    try {
      const result = await invokeResumeFromSave(filepath);
      setFinalNotes(result.final_notes);
      setPlayedNotes(result.played_notes);
      setTotalDuration(result.total_dur);
      setTempoEvents(result.tempo_events);
      setTimeSignatures(result.time_signatures);
      setMeasureBoundaries(result.measure_boundaries);
      setHasCompiledNotes(true);
      setHasCompiledPedal(true);
      setPedalIntervals(result.pedal_intervals);
      setAiCurves(null);
      setPedalConfidence(null);
      setCompiledNotesConfig(null);
      setCompiledPedalConfig(null);
      setDefaultAiCurves(null);
      updateConfig({ pedal_curve_on: result.pedal_curve_on, pedal_curve_off: result.pedal_curve_off });
      setLegacyThresholdNotice(result.legacy_pedal_thresholds);
      setFileName(label);
      setMidiFilePath("");
      setParts([]);
      setSelectedTracksInfo([]);
      clearSnapshot();
      updateSnapshot({
        file: label,
        source: "Save file",
        tracks: result.track_count,
        pedal: `${result.pedal_count} presses`,
      });
      appendLog(`Resumed save: ${label}`);
    } catch (e) {
      appendLog(`Failed to resume save: ${String(e)}`);
      const blocked = blockedInputMessage(e);
      if (blocked !== null) setBlockedInput(blocked);
    }
  }

  async function loadSaveForEditing(filepath: string, label: string) {
    if (!isTauri()) {
      appendLog("Load and Edit unavailable outside the desktop app");
      return;
    }
    setLoadError(null);
    if (isPlayingRef.current) await stop();
    let plan: SaveEditPlan;
    try {
      plan = await invokeLoadSaveForEdit(filepath);
    } catch (e) {
      appendLog(`Failed to open ${label} for editing: ${String(e)}`);
      setLoadError(String(e));
      return;
    }
    const settings = fromBackendConfig(plan.settings);
    const info: SelectedTrackInfo[] = plan.tracks.map((t) => [t.index, t.role]);
    const version = beginSong(plan.midi_file, fileNameFromPath(plan.midi_file));
    let parsed: ParsedMidiStructure;
    try {
      parsed = await parseMidiStructure(plan.midi_file);
    } catch (e) {
      if (version !== songVersionRef.current) return;
      appendLog(`Failed to parse MIDI: ${String(e)}`);
      setLoadError(`The MIDI file could not be read: ${String(e)}`);
      return;
    }
    if (version !== songVersionRef.current) return;
    setTracks(parsed.tracks);
    setOriginalBpm(parsed.initial_bpm);
    setMidiPedals(parsed.midi_pedals);
    setSelectedTracksInfo(info);
    setParts(plan.tracks.map((t) => toTrackPart(t.name, t.note_count, t.role)));
    setLegacyThresholdNotice(plan.legacy_pedal_thresholds);
    updateSnapshot({ tempo: `${Math.round(parsed.initial_bpm)} BPM` });
    updateConfig(settings);
    appendLog(`Opened ${label} for editing`);
    if (await compileNotesNow(info, settings)) await compilePedalNow(settings);
  }

  async function playTranslatedSheet(sheetText: string, bpm: number) {
    if (!isTauri()) {
      appendLog("Sheet playback unavailable outside the desktop app");
      return;
    }
    try {
      const timeline = await invokeCompileNotesFromSheet(configRef.current, sheetText, bpm);
      setFinalNotes(timeline.final_notes);
      setPlayedNotes(timeline.played_notes);
      setTotalDuration(timeline.total_dur);
      setTempoEvents(timeline.tempo_events);
      setTimeSignatures(timeline.time_signatures);
      setMeasureBoundaries(timeline.measure_boundaries);
      setHasCompiledNotes(true);
      setHasCompiledPedal(false);
      setCompiledNotesConfig(null);
      setCompiledPedalConfig(null);
      setAiCurves(null);
      setDefaultAiCurves(null);
      updateConfig(NO_AI_CURVES);
      setFileName("Translated sheet");
      setMidiFilePath("");
      setParts([]);
      setSelectedTracksInfo([]);
      clearSnapshot();
      updateSnapshot({ file: "(pasted sheet)", source: "Virtual Piano import", tempo: `${bpm} BPM` });
      appendLog(`Sheet compiled successful: ${timeline.final_notes.length} note(s)`);
      await compilePedalNow({ ...configRef.current, ...NO_AI_CURVES });
      setIsPaused(false);
      clock.jump(0);
      setPlaybackError(null);
      try {
        await invokeStartPlayback(configRef.current, "", 0);
      } catch (e) {
        reportPlaybackStartFailure(e);
      }
    } catch (e) {
      appendLog(`Failed to play translated sheet: ${String(e)}`);
    }
  }

  async function clearSong() {
    if (isGeneratingPedalRef.current) {
      appendLog("Cannot clear the song while the pedal is generating");
      return;
    }
    if (isPlayingRef.current) await stop();
    if (isTauri()) {
      try {
        await invokeClearLoadedSong();
      } catch (e) {
        appendLog(`Failed to clear the song: ${String(e)}`);
        return;
      }
    }
    songVersionRef.current += 1;
    setFileName("");
    setMidiFilePath("");
    setTracks([]);
    setParts([]);
    setSelectedTracksInfo([]);
    setOriginalBpm(0);
    setMidiPedals(0);
    setTotalDuration(0);
    setFinalNotes([]);
    setPlayedNotes([]);
    setTempoEvents([]);
    setTimeSignatures([]);
    setMeasureBoundaries([]);
    setHasCompiledNotes(false);
    setHasCompiledPedal(false);
    setPedalIntervals([]);
    setAiCurves(null);
    setPedalConfidence(null);
    setCompiledNotesConfig(null);
    setCompiledPedalConfig(null);
    setDefaultAiCurves(null);
    updateConfig(NO_AI_CURVES);
    clock.jump(0);
    liveKeys.clear();
    clearSnapshot();
    appendLog("Cleared the loaded song");
  }

  const aiStats = useMemo(() => statsFromIntervals(pedalIntervals, totalDuration), [pedalIntervals, totalDuration]);

  const value: PlaybackEngineValue = {
    fileName,
    midiFilePath,
    tracks,
    parts,
    originalBpm,
    midiPedals,
    totalDuration,
    finalNotes,
    playedNotes,
    tempoEvents,
    timeSignatures,
    measureBoundaries,
    hasCompiledNotes,
    hasCompiledPedal,
    isGeneratingPedal,
    isSaving,
    saveCount,
    pedalIntervals,
    aiCurves,
    pedalConfidence,
    configDirty,
    defaultAiCurves,
    aiStats,
    isPlaying,
    isPaused,
    clock,
    liveKeys,
    saveDirConfigured,
    openFileBrowser,
    playPrepared,
    loadFile,
    applyConfigChanges,
    discardConfigChanges,
    confirmTrackSelection,
    generatePedal,
    play,
    togglePause,
    stop,
    seek,
    save,
    resumeSave,
    loadSaveForEditing,
    loadError,
    dismissLoadError: () => setLoadError(null),
    playbackError,
    dismissPlaybackError: () => setPlaybackError(null),
    playTranslatedSheet,
    clearSong,
    blockedInput,
    dismissBlockedInput: () => setBlockedInput(null),
    legacyThresholdNotice,
    dismissLegacyThresholdNotice: () => setLegacyThresholdNotice(false),
  };

  return <PlaybackEngineContext.Provider value={value}>{children}</PlaybackEngineContext.Provider>;
}

export function usePlaybackEngine() {
  const ctx = useContext(PlaybackEngineContext);
  if (!ctx) throw new Error("usePlaybackEngine must be used within PlaybackEngineProvider");
  return ctx;
}
