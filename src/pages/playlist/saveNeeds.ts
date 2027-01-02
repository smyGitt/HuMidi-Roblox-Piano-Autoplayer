import { savePathOf, type Playlist } from "./playlists";
import { savesOfSong, type SongSaveRow } from "./songSaves";

export function usableSave<T extends SongSaveRow>(playlist: Playlist, songId: string, saves: T[]): T | null {
  const own = savesOfSong(saves, songId);
  const stored = savePathOf(playlist, songId);
  return own.find((save) => save.path === stored) ?? own[0] ?? null;
}

export function songsNeedingSaves(playlist: Playlist, songIds: string[], saves: SongSaveRow[]): string[] {
  return songIds.filter((songId) => usableSave(playlist, songId, saves) === null);
}
