import { useEffect, useState } from "react";
import { getSongThumbnails, isTauri, listSongFolders } from "./tauri";

export interface LibrarySong {
  songId: string;
  name: string;
  playable: boolean;
}

export function useLibrarySongs(refreshKey = 0) {
  const [songs, setSongs] = useState<LibrarySong[]>([]);
  const [thumbnails, setThumbnails] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!isTauri()) return;
    let cancelled = false;
    void (async () => {
      const folders = await listSongFolders().catch(() => []);
      if (cancelled) return;
      setSongs(
        folders.map((f) => ({
          songId: f.song_id,
          name: f.name,
          playable: f.source === "text_sheet" || f.midi_path !== null,
        })),
      );
      if (folders.length === 0) {
        setThumbnails({});
        return;
      }
      const found = await getSongThumbnails(folders.map((f) => f.song_id)).catch(() => ({}));
      if (!cancelled) setThumbnails(found);
    })();
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  return { songs, thumbnails };
}
