import { moveItem } from "../playback/playFrom";

export interface Playlist {
  id: string;
  name: string;
  songIds: string[];
  shuffle: boolean;
  savePaths?: Record<string, string>;
}

export type RepeatMode = "off" | "all" | "one";

export interface PlaylistQueue {
  playlistId: string;
  order: string[];
  index: number;
  upNext?: string[];
  playing?: string | null;
}

export const EMPTY_QUEUE: PlaylistQueue = { playlistId: "", order: [], index: 0 };

const DEFAULT_NAME = "New playlist";
const FIRST_NUMBERED = 2;
const UNSET_INDEX = -1;

function clean(name: string): string {
  return name.trim();
}

function pruneSaves(savePaths: Record<string, string> | undefined, songIds: string[]): Pick<Playlist, "savePaths"> {
  const kept = Object.entries(savePaths ?? {}).filter(([songId, path]) => songIds.includes(songId) && typeof path === "string" && path !== "");
  return kept.length === 0 ? {} : { savePaths: Object.fromEntries(kept) };
}

function unique(ids: string[]): string[] {
  return [...new Set(ids)];
}

export function defaultPlaylistName(playlists: Playlist[]): string {
  const used = new Set(playlists.map((p) => p.name.toLowerCase()));
  if (!used.has(DEFAULT_NAME.toLowerCase())) return DEFAULT_NAME;
  let n = FIRST_NUMBERED;
  while (used.has(`${DEFAULT_NAME} ${n}`.toLowerCase())) n += 1;
  return `${DEFAULT_NAME} ${n}`;
}

export function parsePlaylists(raw: unknown): Playlist[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const result: Playlist[] = [];
  for (const entry of raw) {
    if (typeof entry !== "object" || entry === null) continue;
    const { id, name, songIds, shuffle, savePaths } = entry as Partial<Playlist>;
    if (typeof id !== "string" || id === "" || typeof name !== "string") continue;
    if (!Array.isArray(songIds) || !songIds.every((s) => typeof s === "string")) continue;
    if (result.some((p) => p.id === id)) continue;
    const trimmed = clean(name);
    const ids = unique(songIds);
    result.push({
      id,
      name: trimmed === "" ? defaultPlaylistName(result) : trimmed,
      songIds: ids,
      shuffle: shuffle === true,
      ...pruneSaves(Array.isArray(savePaths) ? undefined : savePaths, ids),
    });
  }
  return result;
}

export function createPlaylist(playlists: Playlist[], id: string, name = "", songIds: string[] = []): Playlist[] {
  if (playlists.some((p) => p.id === id)) return playlists;
  const trimmed = clean(name);
  const playlist: Playlist = {
    id,
    name: trimmed === "" ? defaultPlaylistName(playlists) : trimmed,
    songIds: unique(songIds),
    shuffle: false,
  };
  return [...playlists, playlist];
}

function update(playlists: Playlist[], id: string, change: (playlist: Playlist) => Playlist): Playlist[] {
  const at = playlists.findIndex((p) => p.id === id);
  if (at === UNSET_INDEX) return playlists;
  const changed = change(playlists[at]);
  if (changed === playlists[at]) return playlists;
  return playlists.map((p, i) => (i === at ? changed : p));
}

export function renamePlaylist(playlists: Playlist[], id: string, name: string): Playlist[] {
  const trimmed = clean(name);
  if (trimmed === "") return playlists;
  return update(playlists, id, (p) => (p.name === trimmed ? p : { ...p, name: trimmed }));
}

export function deletePlaylist(playlists: Playlist[], id: string): Playlist[] {
  return playlists.some((p) => p.id === id) ? playlists.filter((p) => p.id !== id) : playlists;
}

export function addSongs(playlists: Playlist[], id: string, songIds: string[]): Playlist[] {
  return update(playlists, id, (p) => {
    const fresh = unique(songIds).filter((s) => !p.songIds.includes(s));
    return fresh.length === 0 ? p : { ...p, songIds: [...p.songIds, ...fresh] };
  });
}

export function removeSong(playlists: Playlist[], id: string, songId: string): Playlist[] {
  return update(playlists, id, (p) => {
    if (!p.songIds.includes(songId)) return p;
    const songIds = p.songIds.filter((s) => s !== songId);
    const { savePaths: _dropped, ...rest } = p;
    return { ...rest, songIds, ...pruneSaves(p.savePaths, songIds) };
  });
}

export function setSongSave(playlists: Playlist[], id: string, songId: string, savePath: string | null): Playlist[] {
  return update(playlists, id, (p) => {
    if (!p.songIds.includes(songId)) return p;
    const current = p.savePaths?.[songId] ?? null;
    if (current === savePath) return p;
    const { savePaths: _dropped, ...rest } = p;
    const next = { ...(p.savePaths ?? {}) };
    if (savePath === null) delete next[songId];
    else next[songId] = savePath;
    return { ...rest, ...pruneSaves(next, p.songIds) };
  });
}

export function savePathOf(playlist: Playlist, songId: string): string | null {
  return playlist.savePaths?.[songId] ?? null;
}

export function moveSong(playlists: Playlist[], id: string, from: number, to: number): Playlist[] {
  return update(playlists, id, (p) => {
    const songIds = moveItem(p.songIds, from, to);
    return songIds === p.songIds ? p : { ...p, songIds };
  });
}

export function setShuffle(playlists: Playlist[], id: string, shuffle: boolean): Playlist[] {
  return update(playlists, id, (p) => (p.shuffle === shuffle ? p : { ...p, shuffle }));
}

export function playableSongIds(playlist: Playlist, knownSongIds: Set<string>): string[] {
  return playlist.songIds.filter((s) => knownSongIds.has(s));
}

export function buildQueue(songIds: string[], shuffle: boolean, random: () => number = Math.random): string[] {
  const order = [...songIds];
  if (!shuffle) return order;
  for (let i = order.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

export function startQueue(
  playlistId: string,
  songIds: string[],
  shuffle: boolean,
  random: () => number = Math.random,
  startSongId?: string,
): PlaylistQueue {
  if (songIds.length === 0) return EMPTY_QUEUE;
  const startsAt = startSongId === undefined ? UNSET_INDEX : songIds.indexOf(startSongId);
  if (!shuffle) return { playlistId, order: [...songIds], index: Math.max(startsAt, 0) };
  if (startsAt === UNSET_INDEX) return { playlistId, order: buildQueue(songIds, true, random), index: 0 };
  const rest = buildQueue(
    songIds.filter((s) => s !== startSongId),
    true,
    random,
  );
  return { playlistId, order: [songIds[startsAt], ...rest], index: 0 };
}

export function nowPlayingOf(queue: PlaylistQueue): string | null {
  if (queue.order.length === 0) return null;
  return queue.playing ?? queue.order[queue.index];
}

export function enqueue(queue: PlaylistQueue, songId: string): PlaylistQueue {
  if (queue.order.length === 0) return queue;
  return { ...queue, upNext: [...(queue.upNext ?? []), songId] };
}

export function enqueueNext(queue: PlaylistQueue, songId: string): PlaylistQueue {
  if (queue.order.length === 0) return queue;
  return { ...queue, upNext: [songId, ...(queue.upNext ?? [])] };
}

export function clearUpNext(queue: PlaylistQueue): PlaylistQueue {
  return (queue.upNext ?? []).length === 0 ? queue : { ...queue, upNext: [] };
}

export function nextOf(queue: PlaylistQueue, repeat: RepeatMode, finished = false): PlaylistQueue | null {
  if (queue.order.length === 0) return null;
  if (finished && repeat === "one") return queue;
  const [queued, ...rest] = queue.upNext ?? [];
  if (queued !== undefined) return { ...queue, playing: queued, upNext: rest };
  if (queue.index + 1 < queue.order.length) return { ...queue, playing: null, index: queue.index + 1 };
  return repeat === "all" ? { ...queue, playing: null, index: 0 } : null;
}

export function previousOf(queue: PlaylistQueue): PlaylistQueue | null {
  if (queue.order.length === 0) return null;
  if (queue.playing) return { ...queue, playing: null };
  return queue.index > 0 ? { ...queue, index: queue.index - 1 } : null;
}

const NEXT_REPEAT: Record<RepeatMode, RepeatMode> = { off: "all", all: "one", one: "off" };

export function cycleRepeat(repeat: RepeatMode): RepeatMode {
  return NEXT_REPEAT[repeat];
}

export function playlistCover(playlist: Playlist, thumbnails: Record<string, string>): string | null {
  for (const id of playlist.songIds) {
    if (thumbnails[id]) return thumbnails[id];
  }
  return null;
}
