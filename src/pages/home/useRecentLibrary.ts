import { useEffect, useState } from "react";
import { getSaveDir, getSongThumbnails, isTauri, listSaves, listSongFolders, type SongFolder } from "../../lib/tauri";
import { recentSongs, type RecentSong } from "../playback/recentSongs";

interface RecentLibrary {
  songs: RecentSong[];
  thumbnails: Record<string, string>;
}

const EMPTY: RecentLibrary = { songs: [], thumbnails: {} };

export function useRecentLibrary(refreshKey: number): RecentLibrary {
  const [library, setLibrary] = useState<RecentLibrary>(EMPTY);

  useEffect(() => {
    if (!isTauri()) return;
    let cancelled = false;
    async function load() {
      try {
        const dir = await getSaveDir();
        const saves = dir ? await listSaves(dir) : [];
        const folders = await listSongFolders().catch(() => [] as SongFolder[]);
        const songs = recentSongs(saves, folders);
        const thumbnails =
          songs.length > 0 ? await getSongThumbnails(songs.map((s) => s.songId)).catch(() => ({})) : {};
        if (!cancelled) setLibrary({ songs, thumbnails });
      } catch {
        if (!cancelled) setLibrary(EMPTY);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  return library;
}
