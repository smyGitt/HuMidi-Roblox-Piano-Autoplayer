import type { SongFolder, SongOrigin, SongSource } from "../../lib/tauri";

export interface SaveGroup<T> {
  songId: string;
  songName: string;
  saves: T[];
}

export interface FolderGroup<T> extends SaveGroup<T> {
  midiPath: string | null;
  source: SongSource;
  origin: SongOrigin | null;
}

export function groupSavesBySong<T extends { songId: string; songName: string }>(saves: T[]): SaveGroup<T>[] {
  const groups = new Map<string, SaveGroup<T>>();
  for (const save of saves) {
    const existing = groups.get(save.songId);
    if (existing) existing.saves.push(save);
    else groups.set(save.songId, { songId: save.songId, songName: save.songName, saves: [save] });
  }
  return [...groups.values()];
}

export function withSongFolders<T>(groups: SaveGroup<T>[], folders: SongFolder[]): FolderGroup<T>[] {
  const byId = new Map(folders.map((f) => [f.song_id, f]));
  const merged: FolderGroup<T>[] = groups.map((g) => {
    const folder = byId.get(g.songId);
    return { ...g, songName: folder?.name ?? g.songName, midiPath: folder?.midi_path ?? null, source: folder?.source ?? "midi", origin: folder?.origin ?? null };
  });
  const present = new Set(groups.map((g) => g.songId));
  for (const folder of folders) {
    if (!present.has(folder.song_id)) {
      merged.push({ songId: folder.song_id, songName: folder.name, saves: [], midiPath: folder.midi_path, source: folder.source ?? "midi", origin: folder.origin ?? null });
    }
  }
  return merged;
}
