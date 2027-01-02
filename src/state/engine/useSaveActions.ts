import {
  isTauri,
  parseMidiStructure,
  savePlayback as invokeSavePlayback,
  resumeFromSave as invokeResumeFromSave,
  loadSaveForEdit as invokeLoadSaveForEdit,
  fromBackendConfig,
  blockedInputMessage,
  type SelectedTrackInfo,
  type ParsedMidiStructure,
  type SaveEditPlan,
  type PedalData,
} from "../../lib/tauri";
import { defaultSaveName } from "../../lib/saveName";
import type { PlaybackConfig } from "../../pages/playback/types";
import type { SnapshotKey } from "../LogContext";
import { fileNameFromPath, toTrackPart } from "./format";
import type { SaveResult } from "./types";
import type { SongState } from "./useSongState";

interface Deps {
  song: SongState;
  configRef: { current: PlaybackConfig };
  updateConfig: (patch: Partial<PlaybackConfig>) => void;
  appendLog: (message: string) => void;
  clearSnapshot: () => void;
  updateSnapshot: (fields: Partial<Record<SnapshotKey, string | number | null>>) => void;
  stop: () => Promise<void>;
  compileNotesNow: (info: SelectedTrackInfo[], configOverride?: PlaybackConfig) => Promise<boolean>;
  compilePedalNow: (configOverride?: PlaybackConfig) => Promise<PedalData | null>;
  beginSong: (path: string, name: string) => number;
  isSavingRef: { current: boolean };
  isGeneratingPedalRef: { current: boolean };
  isPlayingRef: { current: boolean };
  songVersionRef: { current: number };
}

/** Writing a playback save, resuming one, and reopening one for editing. */
export function useSaveActions({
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
}: Deps) {
  const {
    fileName,
    setFileName,
    midiFilePath,
    setMidiFilePath,
    setTracks,
    setParts,
    selectedTracksInfo,
    setSelectedTracksInfo,
    setOriginalBpm,
    setMidiPedals,
    setTotalDuration,
    setFinalNotes,
    setPlayedNotes,
    setEchoNotes,
    setTempoEvents,
    setTimeSignatures,
    setMeasureBoundaries,
    setHasCompiledNotes,
    hasCompiledPedal,
    setHasCompiledPedal,
    setIsSaving,
    setBlockedInput,
    setLegacyThresholdNotice,
    setLoadError,
    setSaveCount,
    setPedalIntervals,
    setAiCurves,
    setPedalConfidence,
    setCompiledNotesConfig,
    setCompiledPedalConfig,
    setDefaultAiCurves,
  } = song;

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
      setEchoNotes([]);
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

  return { save, resumeSave, loadSaveForEditing };
}
