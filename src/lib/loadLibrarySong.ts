import { fileNameFromPath } from "./fileNameFromPath";
import type { SongFolder, SongSheet } from "./tauri";

export interface LoadLibrarySongDeps {
  listSongFolders: () => Promise<SongFolder[]>;
  getSongSheet: (songId: string) => Promise<SongSheet>;
  expectLoadFlow: () => void;
  loadFile: (path: string, name: string) => Promise<void>;
  loadTranslatedSheet: (text: string, bpm: number, songId: string) => Promise<void>;
}

export interface LoadedLibrarySong {
  midiPath: string | null;
}

export async function loadLibrarySong(songId: string, deps: LoadLibrarySongDeps): Promise<LoadedLibrarySong | null> {
  const folders = await deps.listSongFolders();
  const folder = folders.find((f) => f.song_id === songId);
  if (!folder) return null;
  if (folder.source === "text_sheet") {
    const sheet = await deps.getSongSheet(songId);
    await deps.loadTranslatedSheet(sheet.text, sheet.bpm, songId);
    return { midiPath: null };
  }
  if (!folder.midi_path) return null;
  deps.expectLoadFlow();
  await deps.loadFile(folder.midi_path, fileNameFromPath(folder.midi_path));
  return { midiPath: folder.midi_path };
}
