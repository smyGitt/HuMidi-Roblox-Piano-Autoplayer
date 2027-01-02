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

export function chooseOnly(entry: PlayFrom, path: string | null): PlayFrom {
  return { ...entry, saves: path === null ? [] : [path] };
}

export function toggleChecked(entry: PlayFrom, path: string): PlayFrom {
  return chooseOnly(entry, entry.saves[0] === path ? null : path);
}

export function moveItem<T>(list: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return list;
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

export function existingChecked(entry: PlayFrom, existingPaths: string[]): string[] {
  const existing = new Set(existingPaths);
  return entry.saves.filter((p) => existing.has(p));
}
