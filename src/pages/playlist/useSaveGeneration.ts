import { useCallback, useEffect, useRef, useState } from "react";
import { fileNameFromPath } from "../../lib/fileNameFromPath";
import type { LoadLibrarySongDeps } from "../../lib/loadLibrarySong";
import type { SongFolder } from "../../lib/tauri";
import {
  cancelJob,
  currentSongOf,
  finishSong,
  firstMidiSong,
  playAfterOf,
  progressText,
  selectionFor,
  startJob,
  withTemplate,
  type BatchJob,
  type PlayAfter,
  type Selection,
} from "./saveBatch";

type Stage = "start" | "interactive-loaded" | "choose" | "parsed" | "notes-done" | "ready-to-save";

export interface GenerationEngine {
  tracks: { index: number; is_drum: boolean }[];
  midiFilePath: string | null;
  sheetSongId: string | null;
  hasCompiledNotes: boolean;
  hasCompiledPedal: boolean;
  isSaving: boolean;
  loadFile: LoadLibrarySongDeps["loadFile"];
  loadTranslatedSheet: LoadLibrarySongDeps["loadTranslatedSheet"];
  ensureNotes: (selection: Selection[], recompileIfDirty: boolean) => Promise<boolean>;
  generatePedal: () => Promise<void>;
  save: () => Promise<{ path: string } | { error: string }>;
}

export interface GenerationLoadFlow {
  expect: () => void;
  dismiss: () => void;
  label: (text: string | null) => void;
  active: boolean;
}

interface SaveGenerationOptions {
  engine: GenerationEngine;
  loadFlow: GenerationLoadFlow;
  folders: Pick<LoadLibrarySongDeps, "listSongFolders" | "getSongSheet">;
  setSongSave: (playlistId: string, songId: string, savePath: string | null) => void;
  appendLog: (line: string) => void;
  onComplete: (playlistId: string, playAfter: PlayAfter | null) => void;
}

const UNKNOWN_SONG_NAME = "this song";
const PLAY_LABEL = "Generate and play playlist";
const GENERATE_LABEL = "Generate saves";

export function useSaveGeneration({ engine, loadFlow, folders, setSongSave, appendLog, onComplete }: SaveGenerationOptions) {
  const [job, setJobState] = useState<BatchJob | null>(null);
  const [, setTick] = useState(0);
  const jobRef = useRef<BatchJob | null>(null);
  const stageRef = useRef<Stage>("start");
  const busy = useRef(false);
  const tracksBefore = useRef<GenerationEngine["tracks"] | null>(null);
  const folderById = useRef(new Map<string, SongFolder>());
  const latest = useRef({ engine, loadFlow, folders, setSongSave, appendLog, onComplete });
  latest.current = { engine, loadFlow, folders, setSongSave, appendLog, onComplete };

  const setJob = useCallback((next: BatchJob | null) => {
    jobRef.current = next;
    setJobState(next);
  }, []);
  const redrive = useCallback(() => setTick((tick) => tick + 1), []);

  const begin = useCallback(
    async (playlistId: string, songIds: string[], playAfter: PlayAfter | null) => {
      if (songIds.length === 0 || jobRef.current !== null) return;
      const known = await latest.current.folders.listSongFolders();
      folderById.current = new Map(known.map((folder) => [folder.song_id, folder]));
      const names = Object.fromEntries(known.map((folder) => [folder.song_id, folder.name]));
      const interactiveId = firstMidiSong(songIds, (id) => {
        const folder = folderById.current.get(id);
        if (!folder) return undefined;
        return folder.source === "text_sheet" ? "text_sheet" : folder.midi_path ? "midi" : undefined;
      });
      stageRef.current = "start";
      tracksBefore.current = null;
      setJob(startJob({ playlistId, songIds, names, interactiveId, playAfter }));
    },
    [setJob],
  );

  const abort = useCallback(() => {
    if (jobRef.current === null) return;
    latest.current.loadFlow.dismiss();
    latest.current.loadFlow.label(null);
    stageRef.current = "start";
    setJob(null);
  }, [setJob]);

  const cancel = useCallback(() => {
    const current = jobRef.current;
    if (current === null) return;
    if (stageRef.current === "choose") abort();
    else setJob(cancelJob(current));
  }, [abort, setJob]);

  const handleFlowFinish = useCallback(
    (selection: Selection[]): boolean => {
      const current = jobRef.current;
      if (current === null || stageRef.current !== "choose") return false;
      latest.current.loadFlow.label(null);
      setJob(withTemplate(current, selection));
      stageRef.current = "parsed";
      redrive();
      return true;
    },
    [redrive, setJob],
  );

  function nextSong(current: BatchJob, ok: boolean) {
    stageRef.current = "start";
    tracksBefore.current = null;
    setJob(finishSong(current, ok));
  }

  function failSong(current: BatchJob, songId: string, reason: string) {
    const name = current.names[songId] ?? UNKNOWN_SONG_NAME;
    latest.current.appendLog(`Could not make a save for ${name}: ${reason}`);
    nextSong(current, false);
  }

  async function step() {
    const current = jobRef.current;
    if (current === null || busy.current) return;
    const songId = currentSongOf(current);
    if (songId === null) {
      stageRef.current = "start";
      setJob(null);
      if (!current.cancelled) latest.current.onComplete(current.playlistId, playAfterOf(current));
      return;
    }
    const { engine: e, loadFlow: flow, folders: source, setSongSave: store } = latest.current;
    const stage = stageRef.current;
    if (stage === "choose") {
      if (current.cancelled || !flow.active) abort();
      return;
    }
    busy.current = true;
    try {
      if (stage === "start") {
        const folder = folderById.current.get(songId);
        if (!folder) return failSong(current, songId, "it is not in the library");
        if (folder.source === "text_sheet") {
          const sheet = await source.getSongSheet(songId);
          await e.loadTranslatedSheet(sheet.text, sheet.bpm, songId);
          stageRef.current = "ready-to-save";
        } else if (!folder.midi_path) {
          return failSong(current, songId, "it has no MIDI file");
        } else {
          const interactive = songId === current.interactiveId;
          tracksBefore.current = e.tracks;
          if (interactive) {
            flow.label(current.playAfter ? PLAY_LABEL : GENERATE_LABEL);
            flow.expect();
          }
          await e.loadFile(folder.midi_path, fileNameFromPath(folder.midi_path));
          stageRef.current = interactive ? "interactive-loaded" : "parsed";
        }
      } else if (stage === "interactive-loaded") {
        if (e.tracks === tracksBefore.current) {
          flow.dismiss();
          flow.label(null);
          return failSong(current, songId, "the MIDI file could not be read");
        }
        stageRef.current = "choose";
      } else if (stage === "parsed") {
        if (e.tracks === tracksBefore.current) return failSong(current, songId, "the MIDI file could not be read");
        const selection = selectionFor(e.tracks, current.template);
        if (selection.length === 0) return failSong(current, songId, "it has no tracks to play");
        if (!(await e.ensureNotes(selection, true))) return failSong(current, songId, "the notes could not be compiled");
        stageRef.current = "notes-done";
      } else if (stage === "notes-done") {
        if (!e.hasCompiledNotes) return failSong(current, songId, "the notes could not be compiled");
        await e.generatePedal();
        stageRef.current = "ready-to-save";
      } else if (stage === "ready-to-save") {
        if (e.isSaving) return;
        const loaded = e.sheetSongId === songId || (e.sheetSongId === null && !!e.midiFilePath);
        if (!e.hasCompiledPedal || !loaded) return failSong(current, songId, "the pedal could not be generated");
        const result = await e.save();
        if ("path" in result) {
          store(current.playlistId, songId, result.path);
          nextSong(current, true);
        } else {
          failSong(current, songId, result.error);
        }
      }
    } catch (error) {
      failSong(current, songId, String(error));
    } finally {
      busy.current = false;
      redrive();
    }
  }

  useEffect(() => {
    void step();
  });

  const awaitingFlow = job !== null && job.interactiveId !== null && job.template === null;
  return {
    job,
    awaitingFlow,
    progress: job !== null && currentSongOf(job) !== null ? progressText(job) : null,
    begin,
    cancel,
    abort,
    refresh: redrive,
    handleFlowFinish,
  };
}
