import type { SongFolder } from "../../lib/tauri";

export const RECENT_LIMIT = 12;

const UNREADABLE_TIME = Number.NEGATIVE_INFINITY;

export interface RecentSong {
  songId: string;
  name: string;
  lastPlayed: string;
}

interface RecentSave {
  song_id: string;
  song_name: string;
  last_accessed: string;
}

function timeOf(value: string): number {
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? UNREADABLE_TIME : parsed;
}

export function recentSongs(saves: RecentSave[], folders: SongFolder[]): RecentSong[] {
  const folderNames = new Map(folders.map((f) => [f.song_id, f.name]));
  const newest = new Map<string, RecentSong>();
  for (const save of saves) {
    const songId = save.song_id || save.song_name;
    const known = newest.get(songId);
    if (known && timeOf(known.lastPlayed) >= timeOf(save.last_accessed)) continue;
    newest.set(songId, { songId, name: folderNames.get(songId) ?? save.song_name, lastPlayed: save.last_accessed });
  }
  return [...newest.values()].sort((a, b) => timeOf(b.lastPlayed) - timeOf(a.lastPlayed)).slice(0, RECENT_LIMIT);
}
