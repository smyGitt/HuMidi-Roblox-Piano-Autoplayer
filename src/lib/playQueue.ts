import { playOrder } from "./playlist";

export interface Entry {
  file: string;
  /** Put there by "Add to queue" rather than by the list being played. */
  queued?: boolean;
}

export interface PlayQueue {
  /** The playlist being played, in its own order. */
  list: string[];
  /** What plays, in order. Queued songs stay here until another song is picked. */
  entries: Entry[];
  /** -1 while nothing from here has started. */
  position: number;
}

export function startQueue(list: string[], shuffle: boolean, first: number, previous?: PlayQueue | null): PlayQueue {
  const entries: Entry[] = playOrder(list.length, shuffle, first).map((i) => ({ file: list[i] }));
  const position = shuffle ? 0 : first;
  // Songs queued before anything was playing have not had their turn yet.
  if (previous && previous.position < 0) entries.splice(position + 1, 0, ...previous.entries.filter((e) => e.queued));
  return { list, entries, position };
}

/** Places a song right after the current one, behind anything already waiting there. */
export function enqueue(queue: PlayQueue | null, file: string, loaded?: string): PlayQueue {
  const base = queue ?? (loaded ? { list: [loaded], entries: [{ file: loaded }], position: 0 } : { list: [], entries: [], position: -1 });
  let at = base.position + 1;
  while (base.entries[at]?.queued) at++;
  const entries = [...base.entries];
  entries.splice(at, 0, { file, queued: true });
  return { ...base, entries };
}

export function removeEntry(queue: PlayQueue, index: number): PlayQueue {
  return {
    ...queue,
    entries: queue.entries.filter((_, i) => i !== index),
    position: index <= queue.position ? queue.position - 1 : queue.position,
  };
}

/** Puts the list's songs in a new order; queued songs keep following the song they followed. */
function arrange(queue: PlayQueue, list: string[], order: string[]): PlayQueue {
  const after = new Map<string | null, Entry[]>();
  let anchor: string | null = null;
  for (const entry of queue.entries) {
    if (entry.queued) after.set(anchor, [...(after.get(anchor) ?? []), entry]);
    else anchor = entry.file;
  }
  const entries: Entry[] = [...(after.get(null) ?? [])];
  for (const file of order) entries.push({ file }, ...(after.get(file) ?? []));
  const current = queue.entries[queue.position];
  const position = !current
    ? -1
    : current.queued
      ? entries.indexOf(current)
      : entries.findIndex((e) => !e.queued && e.file === current.file);
  return { list, entries, position };
}

/** Follows an edit to the playing playlist. */
export function changeList(queue: PlayQueue, list: string[], shuffle: boolean): PlayQueue {
  const current = queue.entries[queue.position];
  // If the playing song was taken out, finish on the order it started with.
  if (current && !current.queued && !list.includes(current.file)) return queue;
  if (!shuffle) return arrange(queue, list, list);
  const drawn = queue.entries.filter((e) => !e.queued && list.includes(e.file)).map((e) => e.file);
  return arrange(queue, list, [...drawn, ...list.filter((file) => !drawn.includes(file))]);
}

export function reshuffle(queue: PlayQueue, shuffle: boolean): PlayQueue {
  let at = queue.position;
  while (at >= 0 && queue.entries[at].queued) at--;
  if (at < 0) return queue;
  const first = queue.list.indexOf(queue.entries[at].file);
  if (first < 0) return queue;
  return arrange(queue, queue.list, playOrder(queue.list.length, shuffle, first).map((i) => queue.list[i]));
}

/** Points every mention of a file somewhere else, or drops it. */
export function replaceFile(queue: PlayQueue, from: string, to: string | null): PlayQueue {
  if (to !== null) {
    const swap = (file: string) => (file === from ? to : file);
    return { ...queue, list: queue.list.map(swap), entries: queue.entries.map((e) => ({ ...e, file: swap(e.file) })) };
  }
  let next = queue;
  for (let i = next.entries.length - 1; i >= 0; i--) {
    if (i !== next.position && next.entries[i].file === from) next = removeEntry(next, i);
  }
  return { ...next, list: next.list.filter((file) => file !== from) };
}
