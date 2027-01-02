import {
  isTauri,
  compileNotes as invokeCompileNotes,
  compilePedal as invokeCompilePedal,
  blockedInputMessage,
  type SelectedTrackInfo,
  type PedalData,
} from "../../lib/tauri";
import type { HandRole } from "../../dialogs/TrackSelectionDialog";
import { hasCurves, type ThresholdCurves } from "../../lib/thresholdCurve";
import type { PlaybackConfig } from "../../pages/playback/types";
import { NOTES_CONFIG_KEYS, PEDAL_CONFIG_KEYS, pickConfig } from "../../pages/playback/compileConfig";
import type { SnapshotKey } from "../LogContext";
import { PREVIEW_CONFIDENCE, PREVIEW_CURVES, PREVIEW_SONG } from "../previewSong";
import { formatSnapshotDuration, toTrackPart } from "./format";
import { NO_AI_CURVES } from "./types";
import type { SongState } from "./useSongState";

interface Deps {
  song: SongState;
  configRef: { current: PlaybackConfig };
  midiFilePathRef: { current: string };
  songVersionRef: { current: number };
  isGeneratingPedalRef: { current: boolean };
  updateConfig: (patch: Partial<PlaybackConfig>) => void;
  appendLog: (message: string) => void;
  updateSnapshot: (fields: Partial<Record<SnapshotKey, string | number | null>>) => void;
  clearSong: () => Promise<void>;
}

/** Turning the chosen tracks into notes and a pedal line. */
export function useCompileActions({
  song,
  configRef,
  midiFilePathRef,
  songVersionRef,
  isGeneratingPedalRef,
  updateConfig,
  appendLog,
  updateSnapshot,
  clearSong,
}: Deps) {
  const {
    tracks,
    setParts,
    setSelectedTracksInfo,
    setTotalDuration,
    setFinalNotes,
    setPlayedNotes,
    setEchoNotes,
    setTempoEvents,
    setTimeSignatures,
    setMeasureBoundaries,
    setHasCompiledNotes,
    setHasCompiledPedal,
    setIsGeneratingPedal,
    setBlockedInput,
    setPedalIntervals,
    setAiCurves,
    setPedalConfidence,
    setCompiledNotesConfig,
    setCompiledPedalConfig,
    setDefaultAiCurves,
    defaultAiCurvesRef,
  } = song;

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
      setEchoNotes([]);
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
      setEchoNotes(timeline.echo_notes ?? []);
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

  return { confirmTrackSelection, compileNotesNow, generatePedal, compilePedalNow };
}
