import { createContext, useContext, useMemo, type ReactNode } from "react";
import { usePersistedState } from "./usePersistedState";
import {
  addSongs,
  createPlaylist,
  deletePlaylist,
  moveSong,
  parsePlaylists,
  removeSong,
  renamePlaylist,
  setShuffle,
  setSongSave,
  type Playlist,
} from "../pages/playlist/playlists";

export const PLAYLISTS_KEY = "ui_playlists";

export interface PlaylistsApi {
  playlists: Playlist[];
  create: (name?: string, songIds?: string[]) => string;
  rename: (id: string, name: string) => void;
  remove: (id: string) => void;
  addSongs: (id: string, songIds: string[]) => void;
  removeSong: (id: string, songId: string) => void;
  moveSong: (id: string, from: number, to: number) => void;
  setShuffle: (id: string, shuffle: boolean) => void;
  setSongSave: (id: string, songId: string, savePath: string | null) => void;
}

const NO_PLAYLISTS: PlaylistsApi = {
  playlists: [],
  create: () => "",
  rename: () => {},
  remove: () => {},
  addSongs: () => {},
  removeSong: () => {},
  moveSong: () => {},
  setShuffle: () => {},
  setSongSave: () => {},
};

const PlaylistsContext = createContext<PlaylistsApi>(NO_PLAYLISTS);

export function PlaylistsProvider({ children }: { children: ReactNode }) {
  const [playlists, setPlaylists] = usePersistedState<Playlist[]>(PLAYLISTS_KEY, [], { parse: parsePlaylists });
  const api = useMemo<PlaylistsApi>(
    () => ({
      playlists,
      create: (name, songIds) => {
        const id = crypto.randomUUID();
        setPlaylists((current) => createPlaylist(current, id, name, songIds));
        return id;
      },
      rename: (id, name) => setPlaylists((current) => renamePlaylist(current, id, name)),
      remove: (id) => setPlaylists((current) => deletePlaylist(current, id)),
      addSongs: (id, songIds) => setPlaylists((current) => addSongs(current, id, songIds)),
      removeSong: (id, songId) => setPlaylists((current) => removeSong(current, id, songId)),
      moveSong: (id, from, to) => setPlaylists((current) => moveSong(current, id, from, to)),
      setShuffle: (id, shuffle) => setPlaylists((current) => setShuffle(current, id, shuffle)),
      setSongSave: (id, songId, savePath) => setPlaylists((current) => setSongSave(current, id, songId, savePath)),
    }),
    [playlists, setPlaylists],
  );
  return <PlaylistsContext.Provider value={api}>{children}</PlaylistsContext.Provider>;
}

export function usePlaylists(): PlaylistsApi {
  return useContext(PlaylistsContext);
}
