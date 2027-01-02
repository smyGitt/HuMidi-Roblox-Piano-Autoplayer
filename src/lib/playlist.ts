export interface Playlist {
  id: string;
  name: string;
  /** Set for a folder playlist: its files are re-read from disk. */
  folder?: string;
  files: string[];
  /** A picture the user chose, kept as a small data URL so the original may move. */
  cover?: string;
  description?: string;
  /** When the playlist was made; unknown for ones from before this was recorded. */
  created?: number;
  /** When each file came into HuMidi. */
  added?: Record<string, number>;
}

export const FAVORITES_ID = "favorites";

/** The favorites playlist always exists and leads the list. */
export function withFavorites(playlists: Playlist[]): Playlist[] {
  const favorites = playlists.find((p) => p.id === FAVORITES_ID) ?? { id: FAVORITES_ID, name: "Favorites", files: [] };
  return [favorites, ...playlists.filter((p) => p.id !== FAVORITES_ID)];
}

/**
 * Dates what just arrived. A song that moves between playlists keeps its first
 * date; songs that were there before dates were recorded stay undated.
 */
export function stampDates(before: Playlist[], after: Playlist[], now: number): Playlist[] {
  return after.map((playlist) => {
    const old = before.find((p) => p.id === playlist.id);
    if (old === playlist) return playlist;
    const fresh = playlist.files.filter((file) => !old?.files.includes(file));
    // The favorites list exists from the start, so it has no creation date.
    const created = old || playlist.id === FAVORITES_ID ? playlist.created : (playlist.created ?? now);
    if (fresh.length === 0) return created === playlist.created ? playlist : { ...playlist, created };
    const added = { ...playlist.added };
    for (const file of fresh) {
      const elsewhere = before.find((p) => p.files.includes(file));
      const date = elsewhere ? elsewhere.added?.[file] : now;
      if (date !== undefined) added[file] ??= date;
    }
    return { ...playlist, created, added };
  });
}

/** The playlist to show a song as coming from: its own one before Favorites. */
export function homeOf(playlists: Playlist[], file: string): Playlist | undefined {
  const holding = playlists.filter((p) => p.files.includes(file));
  return holding.find((p) => p.id !== FAVORITES_ID) ?? holding[0];
}

export function formatDate(time: number | undefined): string {
  return time === undefined ? "" : new Date(time).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export const LOOP_MODES = ["off", "all", "one"] as const;
export type LoopMode = (typeof LOOP_MODES)[number];

export function parsePlaylists(value: unknown): Playlist[] | undefined {
  if (!Array.isArray(value)) return undefined;
  return value.filter(
    (p): p is Playlist =>
      typeof p?.id === "string" &&
      typeof p.name === "string" &&
      (p.folder === undefined || typeof p.folder === "string") &&
      (p.cover === undefined || typeof p.cover === "string") &&
      (p.description === undefined || typeof p.description === "string") &&
      (p.created === undefined || typeof p.created === "number") &&
      (p.added === undefined || (typeof p.added === "object" && p.added !== null)) &&
      Array.isArray(p.files) &&
      p.files.every((f: unknown) => typeof f === "string"),
  );
}

export function songName(path: string): string {
  return (path.split(/[\\/]/).pop() ?? path).replace(/\.midi?$/i, "");
}

/** The order to play `length` songs in. When shuffled, `first` stays first. */
export function playOrder(length: number, shuffle: boolean, first: number, random = Math.random): number[] {
  const order = Array.from({ length }, (_, i) => i);
  if (!shuffle) return order;
  const rest = order.filter((i) => i !== first);
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [rest[i], rest[j]] = [rest[j], rest[i]];
  }
  return [first, ...rest];
}

/** The position one song forward or back, or null past either end without loop. */
export function neighbour(length: number, position: number, step: 1 | -1, loop: LoopMode): number | null {
  const target = position + step;
  if (target >= 0 && target < length) return target;
  return loop === "off" || length === 0 ? null : (target + length) % length;
}

/** `files` with the entry at `from` moved to `to`. */
export function moveItem<T>(files: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= files.length || to >= files.length) return files;
  const next = [...files];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}

/** `files` with `file` sitting before what is now at `index`, listed once. */
export function insertAt(files: string[], file: string, index: number): string[] {
  const before = files.slice(0, index).filter((f) => f !== file);
  const after = files.slice(index).filter((f) => f !== file);
  return [...before, file, ...after];
}

/** A folder's current files, keeping the user's order; new files go last. */
export function mergeFolderFiles(saved: string[], listed: string[]): string[] {
  const present = new Set(listed);
  const kept = saved.filter((file) => present.has(file));
  const known = new Set(kept);
  return [...kept, ...listed.filter((file) => !known.has(file))];
}
