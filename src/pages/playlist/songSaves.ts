export interface SongSaveRow {
  path: string;
  filename: string;
  song_id: string;
  song_name: string;
  created: string;
}

const UNREADABLE_TIME = Number.NEGATIVE_INFINITY;
const JSON_EXTENSION = /\.json$/i;

function timeOf(value: string): number {
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? UNREADABLE_TIME : parsed;
}

export function savesOfSong<T extends SongSaveRow>(saves: T[], songId: string): T[] {
  return saves
    .filter((s) => (s.song_id || s.song_name) === songId)
    .sort((a, b) => timeOf(b.created) - timeOf(a.created));
}

export function newestSaveOf<T extends SongSaveRow>(saves: T[], songId: string): T | null {
  return savesOfSong(saves, songId)[0] ?? null;
}

export function saveLabel(filename: string): string {
  return filename.replace(JSON_EXTENSION, "");
}
