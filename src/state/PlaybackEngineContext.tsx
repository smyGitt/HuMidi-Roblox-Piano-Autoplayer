import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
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
  checkAccessibilityPermission,
  togglePause as invokeTogglePause,
  stopPlayback as invokeStopPlayback,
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
import { fileNameFromPath } from "../lib/fileNameFromPath";
import { defaultSaveName } from "../lib/saveName";
import { activePitchesAt, buildNoteTimeline, pedalActiveAt } from "../lib/noteTimeline";
import type { HandRole } from "../dialogs/TrackSelectionDialog";
import type { TrackPart } from "../pages/playback/LoadedParts";
import type { PedalAiStats } from "../pages/playback/PedalThresholds";
import { PlaybackClock } from "./playbackClock";
import { LiveKeys } from "./liveKeys";
import { PREVIEW_CONFIDENCE, PREVIEW_CURVES, PREVIEW_SONG } from "./previewSong";
import type { PedalConfidence } from "../lib/pedalPreview";
import { hasCurves, type ThresholdCurves } from "../lib/thresholdCurve";
import { DEFAULT_CONFIG, type PlaybackConfig } from "../pages/playback/types";
import { NOTES_CONFIG_KEYS, PEDAL_CONFIG_KEYS, configDiffers, pickConfig } from "../pages/playback/compileConfig";
import { planNotes, sameSelection } from "../lib/notesPlan";

interface PlaybackEngineValue {
  fileName: string;
  midiFilePath: string;
  tracks: TrackSummary[];
  parts: TrackPart[];
  originalBpm: number;
  sheetBpm: number;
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
  pedalStale: boolean;
  defaultAiCurves: ThresholdCurves | null;
  aiStats: PedalAiStats | null;
  isPlaying: boolean;
  finishedCount: number;
  isPaused: boolean;
  clock: PlaybackClock;
  liveKeys: LiveKeys;
  saveDirConfigured: boolean;

  openFileBrowser: () => Promise<void>;
  loadFile: (path: string, name: string) => Promise<void>;
  applyConfigChanges: () => Promise<void>;
  discardConfigChanges: () => void;
  confirmTrackSelection: (selection: { index: number; role: HandRole }[]) => Promise<void>;
  ensureNotes: (selection: { index: number; role: HandRole }[], recompileIfDirty: boolean) => Promise<boolean>;
  generatePedal: () => Promise<void>;
  play: () => Promise<void>;
  togglePause: () => Promise<void>;
  stop: () => Promise<void>;
  seek: (time: number) => Promise<void>;
  isSaving: boolean;
  saveCount: number;
  refreshLibrary: () => void;
  sheetSongId: string | null;
  setSheetSongId: (songId: string | null) => void;
  save: (name?: string, overwrite?: boolean) => Promise<SaveResult>;
  resumeSave: (filepath: string, label: string) => Promise<boolean>;
  loadSaveForEditing: (filepath: string, label: string) => Promise<void>;
  loadSaveWithCurrentSettings: (filepath: string, label: string) => Promise<void>;
  loadError: string | null;
  dismissLoadError: () => void;
  playbackError: string | null;
  dismissPlaybackError: () => void;
  accessibilityMissing: boolean;
  accessibilityNotice: boolean;
  dismissAccessibilityNotice: () => void;
  dismissAccessibilityMissing: () => void;
  loadTranslatedSheet: (sheetText: string, bpm: number, songId?: string | null) => Promise<void>;
  clearSong: () => Promise<void>;
  blockedInput: string | null;
  dismissBlockedInput: () => void;
  legacyThresholdNotice: boolean;
  dismissLegacyThresholdNotice: () => void;
}

export type SaveResult = { path: string } | { error: string };

const NO_AI_CURVES = {
  pedal_curve_on: DEFAULT_CONFIG.pedal_curve_on,
  pedal_curve_off: DEFAULT_CONFIG.pedal_curve_off,
};

const PlaybackEngineContext = createContext<PlaybackEngineValue | null>(null);

function toTrackPart(name: string, noteCount: number, role: string): TrackPart {
  const roleLabel = role === "Auto-Detect" ? "Auto" : role === "Left Hand" ? "Left" : "Right";
  return { name, meta: `♩ ${noteCount} · ${roleLabel}` };
}

function formatSnapshotDuration(totalDur: number): string {
  const minutes = Math.floor(totalDur / 60);
  const seconds = Math.floor(totalDur % 60);
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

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
  const { config, updateConfig } = usePlaybackConfig();
  const { appendLog, updateSnapshot, clearSnapshot } = useLog();

  const [fileName, setFileName] = useState("");
  const [midiFilePath, setMidiFilePath] = useState("");
  const [tracks, setTracks] = useState<TrackSummary[]>([]);
  const [parts, setParts] = useState<TrackPart[]>([]);
  const [selectedTracksInfo, setSelectedTracksInfo] = useState<SelectedTrackInfo[]>([]);
  const [originalBpm, setOriginalBpm] = useState(0);
  const [sheetBpm, setSheetBpm] = useState(0);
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
  const [accessibilityMissing, setAccessibilityMissing] = useState(false);
  const [accessibilityNotice, setAccessibilityNotice] = useState(false);
  const [saveCount, setSaveCount] = useState(0);
  const [sheetSongId, setSheetSongId] = useState<string | null>(null);
  const [pedalIntervals, setPedalIntervals] = useState<[number, number][]>([]);
  const [aiCurves, setAiCurves] = useState<ThresholdCurves | null>(null);
  const [pedalConfidence, setPedalConfidence] = useState<PedalConfidence | null>(null);
  const [compiledNotesConfig, setCompiledNotesConfig] = useState<Partial<PlaybackConfig> | null>(null);
  const [compiledPedalConfig, setCompiledPedalConfig] = useState<Partial<PlaybackConfig> | null>(null);
  const [defaultAiCurves, setDefaultAiCurves] = useState<ThresholdCurves | null>(null);
  const defaultAiCurvesRef = useRef(defaultAiCurves);
  defaultAiCurvesRef.current = defaultAiCurves;
  const [isPlaying, setIsPlaying] = useState(false);
  const [finishedCount, setFinishedCount] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [clock] = useState(() => new PlaybackClock({ selfTimed: !isTauri() }));
  const [liveKeys] = useState(() => new LiveKeys());
  const [saveDirConfigured, setSaveDirConfigured] = useState(false);
  const running = isPlaying && !isPaused;

  const configRef = useRef(config);
  configRef.current = config;
  const midiFilePathRef = useRef(midiFilePath);
  midiFilePathRef.current = midiFilePath;
  const updateConfigRef = useRef(updateConfig);
  updateConfigRef.current = updateConfig;
  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;
  const isGeneratingPedalRef = useRef(false);
  const atEndRef = useRef(false);
  const isSavingRef = useRef(false);
  const songVersionRef = useRef(0);
  const notesJobRef = useRef<Promise<boolean> | null>(null);
  const hasCompiledNotesRef = useRef(hasCompiledNotes);
  hasCompiledNotesRef.current = hasCompiledNotes;
  const selectedTracksInfoRef = useRef(selectedTracksInfo);
  selectedTracksInfoRef.current = selectedTracksInfo;
  const compiledNotesConfigRef = useRef(compiledNotesConfig);
  compiledNotesConfigRef.current = compiledNotesConfig;
  useEffect(() => {
    if (!isTauri()) return;
    let active = true;
    void accessibilityIsMissing().then((missing) => {
      if (active && missing) setAccessibilityNotice(true);
    });
    return () => {
      active = false;
    };
  }, []);

  const playRef = useRef(play);
  playRef.current = play;
  const stopRef = useRef(stop);
  stopRef.current = stop;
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
        setFinishedCount((count) => count + 1);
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
        atEndRef.current = false;
        setIsPlaying(true);
      }),
      onEvent("hotkey_toggle_requested", () => {
        void (isPlayingRef.current ? togglePauseRef.current() : playRef.current());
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
    setMidiFilePath(path);
    midiFilePathRef.current = path;
    setSheetSongId(null);
    setFileName(name);
    setHasCompiledNotes(false);
    setHasCompiledPedal(false);
    hasCompiledNotesRef.current = false;
    selectedTracksInfoRef.current = [];
    compiledNotesConfigRef.current = null;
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
    setSheetBpm(0);
    appendLog(`Loading ${name}`);
    clearSnapshot();
    updateSnapshot({ file: name, source: "MIDI file" });
    return version;
  }, [appendLog]);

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
      updateSnapshot({ tempo: `${Math.round(parsed.initial_bpm)} BPM` });
      appendLog(`Parsed ${parsed.tracks.length} track(s) successful`);
    } catch (e) {
      if (version !== songVersionRef.current) return;
      appendLog(`Failed to parse MIDI: ${String(e)}`);
    }
  }, [appendLog, beginSong]);

  async function openFileBrowser() {
    if (!isTauri()) {
      appendLog("File dialog unavailable outside the desktop app");
      return;
    }
    const midiDir = await getMidiDir().catch(() => "");
    const selected = await openDialog({
      multiple: false,
      filters: [{ name: "MIDI", extensions: ["mid", "midi"] }],
      defaultPath: midiDir || undefined,
    });
    if (typeof selected === "string") {
      await loadFile(selected, fileNameFromPath(selected));
    }
  }

  async function selectParts(selection: { index: number; role: HandRole }[]): Promise<boolean> {
    const info: SelectedTrackInfo[] = selection.map((s) => [s.index, s.role]);
    selectedTracksInfoRef.current = info;
    setSelectedTracksInfo(info);
    setParts(
      selection.map(({ index, role }) => {
        const t = tracks.find((tr) => tr.index === index)!;
        return toTrackPart(t.name, t.note_count, role);
      }),
    );
    return compileNotesNow(info);
  }

  async function confirmTrackSelection(selection: { index: number; role: HandRole }[]) {
    await selectParts(selection);
  }

  async function ensureNotes(selection: { index: number; role: HandRole }[], recompileIfDirty: boolean): Promise<boolean> {
    if (notesJobRef.current) await notesJobRef.current;
    const job = planAndCompileNotes(selection, recompileIfDirty);
    notesJobRef.current = job;
    void job.finally(() => {
      if (notesJobRef.current === job) notesJobRef.current = null;
    });
    return job;
  }

  async function planAndCompileNotes(selection: { index: number; role: HandRole }[], recompileIfDirty: boolean): Promise<boolean> {
    const info: SelectedTrackInfo[] = selection.map((s) => [s.index, s.role]);
    const plan = planNotes({
      compiled: hasCompiledNotesRef.current,
      sameParts: sameSelection(info, selectedTracksInfoRef.current),
      dirty: configDiffers(configRef.current, compiledNotesConfigRef.current, NOTES_CONFIG_KEYS),
      recompileIfDirty,
    });
    if (plan === "skip") return true;
    if (plan === "recompile") return compileNotesNow(info, undefined, true);
    return selectParts(selection);
  }

  async function compileNotesNow(
    info: SelectedTrackInfo[],
    configOverride?: PlaybackConfig,
    keepCurves = false,
  ): Promise<boolean> {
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
      hasCompiledNotesRef.current = true;
      compiledNotesConfigRef.current = pickConfig(configUsed, NOTES_CONFIG_KEYS);
      setCompiledNotesConfig(compiledNotesConfigRef.current);
      setCompiledPedalConfig(null);
      if (!keepCurves) {
        setDefaultAiCurves(null);
        updateConfig(NO_AI_CURVES);
      }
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
      hasCompiledNotesRef.current = true;
      compiledNotesConfigRef.current = pickConfig(configUsed, NOTES_CONFIG_KEYS);
      setCompiledNotesConfig(compiledNotesConfigRef.current);
      setCompiledPedalConfig(null);
      if (!keepCurves) {
        setDefaultAiCurves(null);
        updateConfig(NO_AI_CURVES);
      }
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
  const pedalStale = hasCompiledPedal && notesDirty;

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

  async function accessibilityIsMissing(): Promise<boolean> {
    try {
      return (await checkAccessibilityPermission()) === "denied";
    } catch {
      return false;
    }
  }

  async function play() {
    if (isGeneratingPedalRef.current) return;
    setIsPaused(false);
    if (!isTauri()) {
      setIsPlaying((p) => !p);
      return;
    }
    setPlaybackError(null);
    if (await accessibilityIsMissing()) {
      setAccessibilityMissing(true);
      setAccessibilityNotice(true);
      return;
    }
    setAccessibilityMissing(false);
    setAccessibilityNotice(false);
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

  async function save(name?: string, overwrite = false): Promise<SaveResult> {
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
        overwrite,
        sheetSongId,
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

  async function resumeSave(filepath: string, label: string): Promise<boolean> {
    if (!isTauri()) {
      appendLog("Resume unavailable outside the desktop app");
      return false;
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
      setSheetSongId(null);
      setSheetBpm(0);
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
      return true;
    } catch (e) {
      appendLog(`Failed to resume save: ${String(e)}`);
      const blocked = blockedInputMessage(e);
      if (blocked !== null) setBlockedInput(blocked);
      return false;
    }
  }

  async function loadSaveForEditing(filepath: string, label: string) {
    await openSaveFromMidi(filepath, label, false);
  }

  async function loadSaveWithCurrentSettings(filepath: string, label: string) {
    await openSaveFromMidi(filepath, label, true);
  }

  async function openSaveFromMidi(filepath: string, label: string, useCurrentSettings: boolean) {
    if (!isTauri()) {
      appendLog(useCurrentSettings ? "Load unavailable outside the desktop app" : "Load and Edit unavailable outside the desktop app");
      return;
    }
    setLoadError(null);
    if (isPlayingRef.current) await stop();
    let plan: SaveEditPlan;
    try {
      plan = await invokeLoadSaveForEdit(filepath);
    } catch (e) {
      if (useCurrentSettings) {
        appendLog(`Could not reopen ${label} with the current settings, loading it as saved: ${String(e)}`);
        await resumeSave(filepath, label);
        return;
      }
      appendLog(`Failed to open ${label} for editing: ${String(e)}`);
      setLoadError(String(e));
      return;
    }
    const settings = useCurrentSettings
      ? { ...configRef.current, midi_file: plan.midi_file, pedal_curve_on: [], pedal_curve_off: [] }
      : fromBackendConfig(plan.settings);
    const info: SelectedTrackInfo[] = plan.tracks.map((t) => [t.index, t.role]);
    const version = beginSong(plan.midi_file, fileNameFromPath(plan.midi_file));
    let parsed: ParsedMidiStructure;
    try {
      parsed = await parseMidiStructure(plan.midi_file);
    } catch (e) {
      if (version !== songVersionRef.current) return;
      if (useCurrentSettings) {
        appendLog(`Could not read the MIDI file of ${label}, loading it as saved: ${String(e)}`);
        await resumeSave(filepath, label);
        return;
      }
      appendLog(`Failed to parse MIDI: ${String(e)}`);
      setLoadError(`The MIDI file could not be read: ${String(e)}`);
      return;
    }
    if (version !== songVersionRef.current) return;
    setTracks(parsed.tracks);
    setOriginalBpm(parsed.initial_bpm);
    setSelectedTracksInfo(info);
    setParts(plan.tracks.map((t) => toTrackPart(t.name, t.note_count, t.role)));
    setLegacyThresholdNotice(useCurrentSettings ? false : plan.legacy_pedal_thresholds);
    updateSnapshot({ tempo: `${Math.round(parsed.initial_bpm)} BPM` });
    updateConfig(settings);
    appendLog(useCurrentSettings ? `Opened ${label} with the current settings` : `Opened ${label} for editing`);
    if (await compileNotesNow(info, settings)) await compilePedalNow(settings);
  }

  async function loadTranslatedSheet(sheetText: string, bpm: number, songId: string | null = null) {
    if (!isTauri()) {
      appendLog("Sheet loading unavailable outside the desktop app");
      return;
    }
    if (isPlayingRef.current) await stop();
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
      setSheetSongId(songId);
      setSheetBpm(bpm);
      setParts([]);
      setSelectedTracksInfo([]);
      clearSnapshot();
      updateSnapshot({ file: "(pasted sheet)", source: "Virtual Piano import", tempo: `${bpm} BPM` });
      appendLog(`Sheet compiled successful: ${timeline.final_notes.length} note(s)`);
      await compilePedalNow({ ...configRef.current, ...NO_AI_CURVES });
      setIsPaused(false);
      clock.jump(0);
      setPlaybackError(null);
    } catch (e) {
      appendLog(`Failed to load translated sheet: ${String(e)}`);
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
    hasCompiledNotesRef.current = false;
    selectedTracksInfoRef.current = [];
    compiledNotesConfigRef.current = null;
    setFileName("");
    setMidiFilePath("");
    setSheetSongId(null);
    setTracks([]);
    setParts([]);
    setSelectedTracksInfo([]);
    setOriginalBpm(0);
    setSheetBpm(0);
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
    sheetBpm,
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
    refreshLibrary: () => setSaveCount((c) => c + 1),
    sheetSongId,
    setSheetSongId,
    pedalIntervals,
    aiCurves,
    pedalConfidence,
    configDirty,
    pedalStale,
    defaultAiCurves,
    aiStats,
    isPlaying,
    finishedCount,
    isPaused,
    clock,
    liveKeys,
    saveDirConfigured,
    openFileBrowser,
    loadFile,
    applyConfigChanges,
    discardConfigChanges,
    confirmTrackSelection,
    ensureNotes,
    generatePedal,
    play,
    togglePause,
    stop,
    seek,
    save,
    resumeSave,
    loadSaveForEditing,
    loadSaveWithCurrentSettings,
    loadError,
    dismissLoadError: () => setLoadError(null),
    playbackError,
    dismissPlaybackError: () => setPlaybackError(null),
    accessibilityMissing,
    accessibilityNotice,
    dismissAccessibilityNotice: () => setAccessibilityNotice(false),
    dismissAccessibilityMissing: () => setAccessibilityMissing(false),
    loadTranslatedSheet,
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
