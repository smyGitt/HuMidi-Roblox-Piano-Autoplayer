import type { SongSource } from "./tauri";

export const MIDI_TAG = "MIDI";
export const TEXT_SHEET_TAG = "Text Sheet";
export const PLAYLIST_TAG = "Playlist";

export interface FilterableSong {
  midiPath: string | null;
  source: SongSource;
}

export function matchesTag(song: FilterableSong, tag: string | null): boolean {
  if (tag === PLAYLIST_TAG) return false;
  if (tag === MIDI_TAG) return song.source === "midi" && song.midiPath !== null;
  if (tag === TEXT_SHEET_TAG) return song.source === "text_sheet";
  return true;
}

export function showsPlaylists(tag: string | null): boolean {
  return tag === null || tag === PLAYLIST_TAG;
}

/** The sidebar's own search: a case-insensitive "contains" on the song name. An empty (or blank) query matches everything. */
export function matchesQuery(name: string, query: string): boolean {
  const needle = query.trim().toLocaleLowerCase();
  return needle === "" || name.toLocaleLowerCase().includes(needle);
}
