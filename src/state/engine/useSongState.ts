import { useRef, useState } from "react";
import type {
  BackendNote,
  MeasureBoundary,
  SelectedTrackInfo,
  TempoEvent,
  TimeSignatureEvent,
  TrackSummary,
} from "../../lib/tauri";
import type { TrackPart } from "../../pages/playback/LoadedParts";
import type { PlaybackConfig } from "../../pages/playback/types";
import type { PedalConfidence } from "../../lib/pedalPreview";
import type { ThresholdCurves } from "../../lib/thresholdCurve";

/** Everything the engine knows about the loaded song and what was compiled from it. */
export function useSongState() {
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
  const [echoNotes, setEchoNotes] = useState<BackendNote[]>([]);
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

  return {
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
    echoNotes,
    setEchoNotes,
    setPlayedNotes,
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
    setIsGeneratingPedal,
    isSaving,
    setIsSaving,
    blockedInput,
    setBlockedInput,
    legacyThresholdNotice,
    setLegacyThresholdNotice,
    loadError,
    setLoadError,
    playbackError,
    setPlaybackError,
    saveCount,
    setSaveCount,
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
    defaultAiCurvesRef,
  };
}

export type SongState = ReturnType<typeof useSongState>;
