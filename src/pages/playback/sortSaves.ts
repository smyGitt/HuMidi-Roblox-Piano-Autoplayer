import type { SavedSong } from "./SavedSongsPanel";

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

/**
 * The saves of a song as a track list: pinned saves first, then the rest, each group sorted by name
 * (case-insensitive, natural number order, locale aware so Korean names sort sensibly).
 */
export function sortSaves<T extends Pick<SavedSong, "saveName" | "filepath">>(
  saves: readonly T[],
  isPinned: (filepath: string) => boolean,
): { pinned: T[]; unpinned: T[] } {
  const byName = (a: T, b: T) => collator.compare(a.saveName, b.saveName) || a.filepath.localeCompare(b.filepath);
  const pinned = saves.filter((s) => isPinned(s.filepath)).sort(byName);
  const unpinned = saves.filter((s) => !isPinned(s.filepath)).sort(byName);
  return { pinned, unpinned };
}
