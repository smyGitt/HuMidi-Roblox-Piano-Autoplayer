import { usePersistedIdList } from "./usePersistedIdList";

/** The key the hearted (favourite) songs are saved under in the app config: a list of song keys. */
export const HEARTED_SONGS_KEY = "ui_hearted_songs";

/** Which songs are hearted. A song's key is its library song id, or its MIDI path for a file that is not in the library. */
export function useHeartedSongs() {
  const { has, toggle } = usePersistedIdList(HEARTED_SONGS_KEY);
  return { isHearted: has, toggle };
}
