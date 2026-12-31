import { usePersistedState } from "./usePersistedState";
import { EMPTY_PLAY_FROM, parsePlayFromMap, toggleChecked, type PlayFrom, type PlayFromMap } from "../pages/playback/playFrom";

export const PLAY_FROM_KEY = "ui_play_from";

/** Per song: which saves are checked to play from instead of the MIDI, their order, and the shuffle choice. */
export function usePlayFrom() {
  const [map, setMap] = usePersistedState<PlayFromMap>(PLAY_FROM_KEY, {}, { parse: parsePlayFromMap });
  const get = (songId: string): PlayFrom => map[songId] ?? EMPTY_PLAY_FROM;
  const update = (songId: string, change: (entry: PlayFrom) => PlayFrom) =>
    setMap((current) => ({ ...current, [songId]: change(current[songId] ?? EMPTY_PLAY_FROM) }));
  return {
    get,
    toggle: (songId: string, path: string) => update(songId, (entry) => toggleChecked(entry, path)),
    setOrder: (songId: string, saves: string[]) => update(songId, (entry) => ({ ...entry, saves })),
    setShuffle: (songId: string, shuffle: boolean) => update(songId, (entry) => ({ ...entry, shuffle })),
  };
}
