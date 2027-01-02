import { useEffect, useState } from "react";
import { TAURI_SAVES, readSaves, type SaveSource } from "./saveSource";
import type { SongSaveRow } from "./songSaves";

export function useSongSaves(refreshKey = 0, source: SaveSource = TAURI_SAVES): SongSaveRow[] | null {
  const [saves, setSaves] = useState<SongSaveRow[] | null>(null);
  useEffect(() => {
    let cancelled = false;
    void readSaves(source).then((rows) => {
      if (!cancelled) setSaves(rows);
    });
    return () => {
      cancelled = true;
    };
  }, [refreshKey, source]);
  return saves;
}
