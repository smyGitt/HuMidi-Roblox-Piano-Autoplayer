import { useCallback } from "react";
import { usePlaylists } from "../../state/PlaylistsContext";
import { savePathOf } from "./playlists";
import { TAURI_SAVES, readSaves, type SaveSource } from "./saveSource";
import { newestSaveOf } from "./songSaves";

export function useAddToPlaylist(saves: SaveSource = TAURI_SAVES) {
  const api = usePlaylists();
  const { playlists, addSongs, setSongSave } = api;
  return useCallback(
    async (playlistId: string, songIds: string[]) => {
      if (songIds.length === 0) return;
      addSongs(playlistId, songIds);
      const playlist = playlists.find((p) => p.id === playlistId);
      const onDisk = await readSaves(saves);
      for (const songId of songIds) {
        if (playlist && savePathOf(playlist, songId) !== null) continue;
        const newest = newestSaveOf(onDisk, songId);
        if (newest) setSongSave(playlistId, songId, newest.path);
      }
    },
    [playlists, addSongs, setSongSave, saves],
  );
}
