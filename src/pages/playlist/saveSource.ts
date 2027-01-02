import { getSaveDir, listSaves } from "../../lib/tauri";
import type { SongSaveRow } from "./songSaves";

export interface SaveSource {
  getSaveDir: () => Promise<string>;
  listSaves: (dir: string) => Promise<SongSaveRow[]>;
}

export const TAURI_SAVES: SaveSource = { getSaveDir, listSaves };

export async function readSaves(source: SaveSource): Promise<SongSaveRow[]> {
  try {
    const dir = await source.getSaveDir();
    return dir ? await source.listSaves(dir) : [];
  } catch {
    return [];
  }
}
