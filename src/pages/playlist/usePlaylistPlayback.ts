import { useRef, useState } from "react";
import { getSongSheet, listSongFolders } from "../../lib/tauri";
import type { LoadLibrarySongDeps } from "../../lib/loadLibrarySong";
import type { PlaylistsApi } from "../../state/PlaylistsContext";
import type { Playlist } from "./playlists";
import { songsNeedingSaves, usableSave } from "./saveNeeds";
import { saveLabel, type SongSaveRow } from "./songSaves";
import { TAURI_SAVES, readSaves, type SaveSource } from "./saveSource";
import { usePlaylistPlayer } from "./usePlaylistPlayer";
import { useSaveGeneration, type GenerationEngine, type GenerationLoadFlow } from "./useSaveGeneration";
import type { PlayAfter } from "./saveBatch";


interface PlaylistPlaybackEngine extends GenerationEngine {
  finishedCount: number;
  fileName: string;
  resumeSave: (filepath: string, label: string) => Promise<boolean | void>;
}

export interface SaveCheckPrompt {
  playlistId: string;
  missing: { songId: string; name: string }[];
  withSaves: string[];
  allSongIds: string[];
  startSongId: string | null;
}

interface PlaylistPlaybackOptions {
  engine: PlaylistPlaybackEngine;
  loadFlow: GenerationLoadFlow;
  requestPlay?: () => void;
  appendLog: (line: string) => void;
  playlists: Pick<PlaylistsApi, "playlists" | "setSongSave">;
  folders?: Pick<LoadLibrarySongDeps, "listSongFolders" | "getSongSheet">;
  saves?: SaveSource;
}

const TAURI_FOLDERS = { listSongFolders, getSongSheet };
const UNKNOWN_SONG_NAME = "Unknown song";

export function usePlaylistPlayback({
  engine,
  loadFlow,
  requestPlay,
  appendLog,
  playlists,
  folders = TAURI_FOLDERS,
  saves = TAURI_SAVES,
}: PlaylistPlaybackOptions) {
  const loadedSaveLabels = useRef(new Map<string, string>());
  const playlistsRef = useRef(playlists);
  playlistsRef.current = playlists;
  const [prompt, setPrompt] = useState<SaveCheckPrompt | null>(null);

  function playlistById(playlistId: string): Playlist | null {
    return playlistsRef.current.playlists.find((p) => p.id === playlistId) ?? null;
  }

  async function resolveSave(songId: string, playlistId: string): Promise<SongSaveRow | null> {
    const playlist = playlistById(playlistId);
    if (!playlist) return null;
    const found = usableSave(playlist, songId, await readSaves(saves));
    if (found && playlist.savePaths?.[songId] !== found.path) playlistsRef.current.setSongSave(playlistId, songId, found.path);
    return found;
  }

  async function loadSong(songId: string, playlistId: string): Promise<boolean> {
    try {
      const save = await resolveSave(songId, playlistId);
      if (!save) {
        appendLog(`The playlist song has no save to play: ${songId}`);
        return false;
      }
      const label = saveLabel(save.filename);
      loadedSaveLabels.current.set(songId, label);
      const resumed = await engine.resumeSave(save.path, label);
      if (resumed === false) {
        appendLog(`Could not resume the save for the playlist song: ${label}`);
        return false;
      }
      return true;
    } catch (e) {
      appendLog(`Failed to load the playlist song: ${String(e)}`);
      return false;
    }
  }

  function isSongLoaded(songId: string): boolean {
    const label = loadedSaveLabels.current.get(songId);
    return label !== undefined && engine.fileName === label && engine.midiFilePath === "";
  }

  const player = usePlaylistPlayer({ finishedCount: engine.finishedCount, loadSong, isSongLoaded, requestPlay });

  const generation = useSaveGeneration({
    engine,
    loadFlow,
    folders,
    setSongSave: (playlistId, songId, savePath) => playlistsRef.current.setSongSave(playlistId, songId, savePath),
    appendLog,
    onComplete: (playlistId: string, playAfter: PlayAfter | null) => {
      const playlist = playlistById(playlistId);
      if (playlist && playAfter) player.start(playlist, playAfter.songIds, playAfter.startSongId ?? undefined);
    },
  });

  async function namesOf(songIds: string[]): Promise<{ songId: string; name: string }[]> {
    const known = await folders.listSongFolders().catch(() => []);
    return songIds.map((songId) => ({ songId, name: known.find((f) => f.song_id === songId)?.name ?? UNKNOWN_SONG_NAME }));
  }

  async function start(playlist: Playlist, songIds: string[], startSongId?: string) {
    if (songIds.length === 0) return;
    const missing = songsNeedingSaves(playlist, songIds, await readSaves(saves));
    if (missing.length === 0) {
      player.start(playlist, songIds, startSongId);
      return;
    }
    setPrompt({
      playlistId: playlist.id,
      missing: await namesOf(missing),
      withSaves: songIds.filter((id) => !missing.includes(id)),
      allSongIds: songIds,
      startSongId: startSongId ?? null,
    });
  }

  async function generate(playlist: Playlist, songIds: string[]) {
    const missing = songsNeedingSaves(playlist, songIds, await readSaves(saves));
    if (missing.length > 0) await generation.begin(playlist.id, missing, null);
  }

  async function confirmPrompt() {
    if (!prompt) return;
    setPrompt(null);
    await generation.begin(
      prompt.playlistId,
      prompt.missing.map((m) => m.songId),
      { songIds: prompt.allSongIds, startSongId: prompt.startSongId },
    );
  }

  function playSavedOnly() {
    if (!prompt) return;
    setPrompt(null);
    const playlist = playlistById(prompt.playlistId);
    const startSongId = prompt.startSongId !== null && prompt.withSaves.includes(prompt.startSongId) ? prompt.startSongId : undefined;
    if (playlist) player.start(playlist, prompt.withSaves, startSongId);
  }

  return {
    ...player,
    start,
    generate,
    prompt,
    confirmPrompt,
    playSavedOnly,
    dismissPrompt: () => setPrompt(null),
    generation,
  };
}
