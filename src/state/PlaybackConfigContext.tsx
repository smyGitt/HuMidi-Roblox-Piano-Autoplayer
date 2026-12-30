import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { DEFAULT_CONFIG, type PlaybackConfig } from "../pages/playback/types";
import { configFromSaved, configToPatch } from "../pages/playback/persistedConfig";
import {
  SONG_KEYS,
  parseSongSettings,
  splitPatch,
  type SongSettings,
  type SongSettingsMap,
} from "../pages/playback/songSettings";
import { usePersistedPatch, usePersistedState } from "./usePersistedState";

interface PlaybackConfigContextValue {
  /** The settings in effect: the shared ones, with the loaded song's own on top. */
  config: PlaybackConfig;
  setConfig: (updater: PlaybackConfig | ((c: PlaybackConfig) => PlaybackConfig)) => void;
  updateConfig: (patch: Partial<PlaybackConfig>) => void;
  /** The settings a given file would play with. */
  configFor: (path: string) => PlaybackConfig;
  songPath: string;
  setSongPath: (path: string) => void;
  hasSongSettings: boolean;
  /** Gives a file its own settings, or with null returns it to the shared ones. */
  saveSongSettings: (path: string, settings: PlaybackConfig | null) => void;
  songSettings: SongSettingsMap;
}

const PlaybackConfigContext = createContext<PlaybackConfigContextValue | null>(null);

export function PlaybackConfigProvider({ children }: { children: ReactNode }) {
  const [shared, setShared] = usePersistedPatch<PlaybackConfig>("playback settings", DEFAULT_CONFIG, {
    fromConfig: configFromSaved,
    toPatch: configToPatch,
  });
  const [songs, setSongs] = usePersistedState<SongSettingsMap>("song_settings", {}, { parse: parseSongSettings });
  const [songPath, setPath] = useState("");

  // Refs move ahead of React, so that a change made right after loading a song lands on that song.
  const sharedRef = useRef(shared);
  sharedRef.current = shared;
  const songsRef = useRef(songs);
  songsRef.current = songs;
  const pathRef = useRef(songPath);
  pathRef.current = songPath;

  const setSongPath = useCallback((path: string) => {
    pathRef.current = path;
    setPath(path);
  }, []);

  const configFor = useCallback((path: string) => {
    const own = songsRef.current[path];
    return own ? { ...sharedRef.current, ...own } : sharedRef.current;
  }, []);

  const saveSongs = useCallback(
    (next: SongSettingsMap) => {
      songsRef.current = next;
      setSongs(next);
    },
    [setSongs],
  );

  const updateConfig = useCallback(
    (patch: Partial<PlaybackConfig>) => {
      const path = pathRef.current;
      const own = songsRef.current[path];
      if (!own) {
        setShared((c) => ({ ...c, ...patch }));
        return;
      }
      const [song, rest] = splitPatch(patch);
      if (Object.keys(song).length > 0) saveSongs({ ...songsRef.current, [path]: { ...songsRef.current[path], ...song } });
      if (Object.keys(rest).length > 0) setShared((c) => ({ ...c, ...rest }));
    },
    [saveSongs, setShared],
  );

  const setConfig = useCallback(
    (updater: PlaybackConfig | ((c: PlaybackConfig) => PlaybackConfig)) => {
      if (!songsRef.current[pathRef.current]) {
        setShared(updater);
        return;
      }
      const current = configFor(pathRef.current);
      const next = typeof updater === "function" ? updater(current) : updater;
      const changed = Object.entries(next).filter(([key, value]) => current[key as keyof PlaybackConfig] !== value);
      updateConfig(Object.fromEntries(changed) as Partial<PlaybackConfig>);
    },
    [configFor, setShared, updateConfig],
  );

  const saveSongSettings = useCallback(
    (path: string, settings: PlaybackConfig | null) => {
      if (!path) return;
      const next = { ...songsRef.current };
      if (settings) next[path] = Object.fromEntries(SONG_KEYS.map((k) => [k, settings[k]])) as SongSettings;
      else delete next[path];
      saveSongs(next);
    },
    [saveSongs],
  );

  const own = songs[songPath];
  const config = useMemo(() => (own ? { ...shared, ...own } : shared), [shared, own]);

  const value = useMemo(
    () => ({
      config,
      setConfig,
      updateConfig,
      configFor,
      songPath,
      setSongPath,
      hasSongSettings: own !== undefined,
      saveSongSettings,
      songSettings: songs,
    }),
    [config, setConfig, updateConfig, configFor, songPath, setSongPath, own, saveSongSettings, songs],
  );

  return <PlaybackConfigContext.Provider value={value}>{children}</PlaybackConfigContext.Provider>;
}

export function usePlaybackConfig() {
  const ctx = useContext(PlaybackConfigContext);
  if (!ctx) throw new Error("usePlaybackConfig must be used within PlaybackConfigProvider");
  return ctx;
}
