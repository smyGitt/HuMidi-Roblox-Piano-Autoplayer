import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { usePlaybackConfig } from "./PlaybackConfigContext";
import { useLog } from "./LogContext";
import {
  isTauri,
  parseMidiStructure,
  compileNotesFromSheet as invokeCompileNotesFromSheet,
  startPlayback as invokeStartPlayback,
  setVelocity as invokeSetVelocity,
  loadPreparedSong,
  clearLoadedSong as invokeClearLoadedSong,
  getSaveDir,
  getMidiDir,
} from "../lib/tauri";
import { PlaybackClock } from "./playbackClock";
import { LiveKeys } from "./liveKeys";
import { hasCurves, type ThresholdCurves } from "../lib/thresholdCurve";
import { useLiveEcho } from "./engine/useLiveEcho";
import { useLiveMidi } from "./engine/useLiveMidi";
import { NOTES_CONFIG_KEYS, PEDAL_CONFIG_KEYS, configDiffers, pickConfig } from "../pages/playback/compileConfig";
import { NO_AI_CURVES, type PlaybackEngineValue } from "./engine/types";
import { fileNameFromPath, formatSnapshotDuration, statsFromIntervals, toTrackPart } from "./engine/format";
import { useSongState } from "./engine/useSongState";
import { useHotkeyActions } from "./engine/useHotkeyActions";
import { useSoberRefocus } from "./engine/useSoberRefocus";
import { usePreviewKeys } from "./engine/usePreviewKeys";
import { useEngineEvents } from "./engine/useEngineEvents";
import { useSaveActions } from "./engine/useSaveActions";
import { useCompileActions } from "./engine/useCompileActions";
import { usePlaybackControls } from "./engine/usePlaybackControls";

export type { SaveResult } from "./engine/types";
export { NO_AI_CURVES };

const PlaybackEngineContext = createContext<PlaybackEngineValue | null>(null);

export function PlaybackEngineProvider({ children }: { children: ReactNode }) {
  const { config, globalConfig, updateConfig, configFor, setSongPath, hasSongSettings, saveSongSettings } = usePlaybackConfig();
  const { appendLog, updateSnapshot, clearSnapshot } = useLog();

  const song = useSongState();
  const {
    fileName,
    setFileName,
    midiFilePath,
    setMidiFilePath,
    tracks,
    setTracks,
    parts,
    setParts,
    selectedTracksInfo,
    setSelectedTracksInfo,
    originalBpm,
    setOriginalBpm,
    midiPedals,
    setMidiPedals,
    totalDuration,
    setTotalDuration,
    finalNotes,
    setFinalNotes,
    playedNotes,
    setPlayedNotes,
    echoNotes,
    setEchoNotes,
    tempoEvents,
    setTempoEvents,
    timeSignatures,
    setTimeSignatures,
    measureBoundaries,
    setMeasureBoundaries,
    hasCompiledNotes,
    setHasCompiledNotes,
    hasCompiledPedal,
    setHasCompiledPedal,
    isGeneratingPedal,
    isSaving,
    blockedInput,
    setBlockedInput,
    legacyThresholdNotice,
    setLegacyThresholdNotice,
    loadError,
    setLoadError,
    playbackError,
    setPlaybackError,
    saveCount,
    pedalIntervals,
    setPedalIntervals,
    aiCurves,
    setAiCurves,
    pedalConfidence,
    setPedalConfidence,
    compiledNotesConfig,
    setCompiledNotesConfig,
    compiledPedalConfig,
    setCompiledPedalConfig,
    defaultAiCurves,
    setDefaultAiCurves,
  } = song;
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
  const isGeneratingPedalRef = useRef(false);
  const atEndRef = useRef(false);
  const { play, togglePause, stop, seek, reportPlaybackStartFailure } = usePlaybackControls({
    song,
    configRef,
    clock,
    atEndRef,
    isGeneratingPedalRef,
    isPaused,
    setIsPlaying,
    setIsPaused,
    appendLog,
    // Declared further down; only called once a render has finished.
    generatePedal: () => generatePedal(),
  });
  const { hotkeyActionRef, speedRef } = useHotkeyActions({
    clock,
    config,
    updateConfig,
    appendLog,
    hasCompiledNotes,
    totalDuration,
    originalBpm,
    seek,
  });
  const updateConfigRef = useRef(updateConfig);
  updateConfigRef.current = updateConfig;
  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;
  const isSavingRef = useRef(false);
  const songVersionRef = useRef(0);
  const playRef = useRef(play);
  playRef.current = play;
  const stopRef = useRef(stop);
  stopRef.current = stop;
  useSoberRefocus(running, configRef, appendLog);
  // What you play yourself belongs to no song, so it follows the global settings the page shows.
  useLiveEcho(globalConfig);
  useLiveMidi(globalConfig);

  const togglePauseRef = useRef(togglePause);
  togglePauseRef.current = togglePause;
  const saveRef = useRef<() => unknown>(() => {});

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

  usePreviewKeys(clock, liveKeys, running, playedNotes, pedalIntervals);

  useEngineEvents({
    appendLog,
    clock,
    liveKeys,
    setIsPlaying,
    setIsPaused,
    atEndRef,
    speedRef,
    isPlayingRef,
    togglePauseRef,
    playRef,
    saveRef,
    hotkeyActionRef,
  });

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
    setEchoNotes([]);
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
      setEchoNotes(timeline.echo_notes ?? []);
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

  const { confirmTrackSelection, compileNotesNow, generatePedal, compilePedalNow } = useCompileActions({
    song,
    configRef,
    midiFilePathRef,
    songVersionRef,
    isGeneratingPedalRef,
    updateConfig,
    appendLog,
    updateSnapshot,
    clearSong,
  });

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

  // Whether the compiled song used its own settings. Held while there are changes waiting.
  const compiledWithOwnRef = useRef(false);
  useEffect(() => {
    if (!configDirty) compiledWithOwnRef.current = hasSongSettings;
  }, [configDirty, hasSongSettings]);

  function discardConfigChanges() {
    const compiled = { ...compiledNotesConfig, ...compiledPedalConfig };
    // Undoing "Use default settings" gives the song its own back, rather than writing them globally.
    if (compiledWithOwnRef.current && !hasSongSettings) saveSongSettings(midiFilePath, { ...config, ...compiled });
    updateConfig(compiled);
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
      setEchoNotes(timeline.echo_notes ?? []);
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
    setEchoNotes([]);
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

  const { save, resumeSave, loadSaveForEditing } = useSaveActions({
    song,
    configRef,
    updateConfig,
    appendLog,
    clearSnapshot,
    updateSnapshot,
    stop,
    compileNotesNow,
    compilePedalNow,
    beginSong,
    isSavingRef,
    isGeneratingPedalRef,
    isPlayingRef,
    songVersionRef,
  });
  // The hotkey listener reaches save through a ref.
  saveRef.current = save;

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
    echoNotes,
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
