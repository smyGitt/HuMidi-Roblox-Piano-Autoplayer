/** What a song plays from instead of its plain MIDI: the checked saves, in the user's own order. */
export interface PlayFrom {
  saves: string[];
  shuffle: boolean;
}

export type PlayFromMap = Record<string, PlayFrom>;

export const EMPTY_PLAY_FROM: PlayFrom = { saves: [], shuffle: false };

export function parsePlayFromMap(raw: unknown): PlayFromMap | undefined {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return undefined;
  const result: PlayFromMap = {};
  for (const [songId, value] of Object.entries(raw)) {
    if (typeof value !== "object" || value === null) continue;
    const { saves, shuffle } = value as Partial<PlayFrom>;
    if (!Array.isArray(saves) || !saves.every((s) => typeof s === "string")) continue;
    result[songId] = { saves: [...new Set(saves)], shuffle: shuffle === true };
  }
  return result;
}

/** Checks a save (appended at the bottom) or unchecks it. */
export function toggleChecked(entry: PlayFrom, path: string): PlayFrom {
  const saves = entry.saves.includes(path) ? entry.saves.filter((p) => p !== path) : [...entry.saves, path];
  return { ...entry, saves };
}

/** Moves the item at `from` to position `to`, leaving the rest in order. */
export function moveItem<T>(list: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return list;
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

/** The checked saves that still exist, in the user's order (ids of deleted saves are ignored). */
export function existingChecked(entry: PlayFrom, existingPaths: string[]): string[] {
  const existing = new Set(existingPaths);
  return entry.saves.filter((p) => existing.has(p));
}

/** Which save to load: the top one, or a random one that is not the same as last time when shuffling. */
export function pickPlayFrom(
  paths: string[],
  shuffle: boolean,
  last: string | null,
  random: () => number = Math.random,
): string | null {
  if (paths.length === 0) return null;
  if (!shuffle || paths.length === 1) return paths[0];
  const candidates = paths.filter((p) => p !== last);
  return candidates[Math.floor(random() * candidates.length)] ?? paths[0];
}
