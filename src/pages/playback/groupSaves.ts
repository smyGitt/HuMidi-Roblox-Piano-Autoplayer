export interface SaveGroup<T> {
  songId: string;
  songName: string;
  saves: T[];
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
