export interface Playlist {
  id: string;
  name: string;
  /** Set for a folder playlist: its files are re-read from disk. */
  folder?: string;
  files: string[];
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
export function moveItem(files: string[], from: number, to: number): string[] {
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
