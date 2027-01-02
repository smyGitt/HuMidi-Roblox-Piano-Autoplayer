import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import {
  addToFolder,
  checkSongs,
  setPrepareLimit as invokeSetPrepareLimit,
  discardSong,
  importSong,
  isTauri,
  libraryDir,
  listMidiFiles,
  onEvent,
  prepareSong,
  showOsd,
} from "../lib/tauri";
import { changeList, enqueue, removeEntry, replaceFile, reshuffle, startQueue, type PlayQueue } from "../lib/playQueue";
import { songProblemMessage, toast } from "../lib/toast";
import {
  insertAt,
  LOOP_MODES,
  mergeFolderFiles,
  moveItem,
  neighbour,
  parsePlaylists,
  songName,
  stampDates,
  withFavorites,
  type LoopMode,
  type Playlist,
} from "../lib/playlist";
import { useLog } from "./LogContext";
import { usePlaybackConfig } from "./PlaybackConfigContext";
import { NO_AI_CURVES, usePlaybackEngine } from "./PlaybackEngineContext";
import { parseBoolean, parseOneOf } from "./persistedParsers";
import { usePersistedState } from "./usePersistedState";

/** Settings are often dragged; wait for them to settle before compiling. */
const PREPARE_DELAY_MS = 800;
const DEFAULT_PREPARE_LIMIT = 5;
export const MAX_PREPARE_LIMIT = 50;
const clampLimit = (value: number) => Math.min(Math.max(Math.round(value) || 1, 1), MAX_PREPARE_LIMIT);
const MAX_RECENT = 30;
const QUEUE_ID = "upload-queue";

export type SongStatus = "preparing" | "ready" | "failed";

interface PlaylistContextValue {
  playlists: Playlist[];
  setPlaylists: (update: (current: Playlist[]) => Playlist[]) => void;
  selectedId: string | null;
  select: (id: string | null) => void;
  shuffle: boolean;
  toggleShuffle: () => void;
  loop: LoopMode;
  cycleLoop: () => void;
  /** When off, picking or skipping to a song only loads it, and the end of a song stops there. */
  /** How many songs are kept prepared in memory. */
  prepareLimit: number;
  setPrepareLimit: (limit: number) => void;
  autoNext: boolean;
  toggleAutoNext: () => void;
  /** True while the loaded song is the one the queue is on. */
  active: boolean;
  currentFile: string | null;
  status: Record<string, SongStatus>;
  play: (files: string[], index?: number) => void;
  next: () => void;
  previous: () => void;
  /** Puts several picked files in a temporary playlist that is never saved. */
  queueFiles: (files: string[]) => void;
  clearQueued: () => void;
  /** Saves a playlist's new order, and keeps a running queue in step with it. */
  reorder: (id: string, files: string[]) => void;
  /** The song the queue is on, what follows it, and queued songs already heard. */
  queueNow: string | null;
  upNext: { file: string; position: number; queued?: boolean }[];
  queuedPlayed: { file: string; position: number }[];
  jump: (position: number) => void;
  /** Songs that have been played, newest first. */
  recent: string[];
  /** The playlist a dragged song is over, so the library can mark it. */
  dropOver: string | null;
  setDropOver: (id: string | null) => void;
  addToQueue: (file: string) => void;
  removeFromQueue: (position: number) => void;
  /** True when "next" has somewhere to go. */
  canSkip: boolean;
  /** Puts copies of songs in a playlist; the originals are not touched. */
  addFiles: (files: string[], targetId: string, index?: number) => Promise<number>;
  addToPlaylist: (file: string, targetId: string, index?: number) => Promise<boolean>;
  removeFromPlaylist: (file: string, id: string) => void;
  deletePlaylist: (id: string) => void;
  /** Moves a playlist to another's place in the library. */
  movePlaylist: (id: string, onto: string) => void;
  /** Files of the playlist on screen that cannot be played. */
  problems: Record<string, string>;
}

function parseRecent(value: unknown): string[] | undefined {
  return Array.isArray(value) ? value.filter((f): f is string => typeof f === "string").slice(0, MAX_RECENT) : undefined;
}

const PlaylistContext = createContext<PlaylistContextValue | null>(null);

export function PlaylistProvider({ children }: { children: ReactNode }) {
  const engine = usePlaybackEngine();
  const { config, configFor, songSettings, saveSongSettings } = usePlaybackConfig();
  const { appendLog } = useLog();
  const [saved, setSaved] = usePersistedState<Playlist[]>("playlists", [], { parse: parsePlaylists });
  const [queued, setQueued] = useState<Playlist | null>(null);
  // The temporary queue is listed and edited like a playlist, but kept in memory.
  const kept = withFavorites(saved);
  const playlists = queued ? [...kept, queued] : kept;
  function setPlaylists(update: (current: Playlist[]) => Playlist[]) {
    setSaved((all) => {
      const before = queued ? [...withFavorites(all), queued] : withFavorites(all);
      return stampDates(before, update(before), Date.now()).filter((p) => p.id !== QUEUE_ID);
    });
    setQueued((q) => (q ? (update([q]).find((p) => p.id === QUEUE_ID) ?? null) : null));
  }
  const [shuffle, setShuffle] = usePersistedState("playlist_shuffle", false, { parse: parseBoolean });
  const [loop, setLoop] = usePersistedState<LoopMode>("playlist_loop", "off", { parse: parseOneOf(LOOP_MODES) });
  const [autoNext, setAutoNext] = usePersistedState("playlist_auto_next", true, { parse: parseBoolean });
  const [selectedId, select] = useState<string | null>(null);
  const [queue, setQueue] = useState<PlayQueue | null>(null);
  const [problems, setProblems] = useState<Record<string, string>>({});
  const [root, setRoot] = useState("");
  const [status, setStatus] = useState<Record<string, SongStatus>>({});
  // Loading a song uses up its prepared performance, so count loads to prepare a new one.
  const [loads, setLoads] = useState(0);

  const [recent, setRecent] = usePersistedState<string[]>("recent_songs", [], { parse: parseRecent });
  const [storedLimit, setStoredLimit] = usePersistedState<number>("prepare_limit", DEFAULT_PREPARE_LIMIT, {
    parse: (raw) => (typeof raw === "number" ? raw : undefined),
  });
  const prepareLimit = clampLimit(Number(storedLimit));
  useEffect(() => {
    if (isTauri()) void Promise.resolve(invokeSetPrepareLimit(prepareLimit)).catch((e) => appendLog(String(e)));
  }, [prepareLimit, appendLog]);
  const [dropOver, setDropOver] = useState<string | null>(null);
  const started = engine.isPlaying ? engine.midiFilePath : "";
  useEffect(() => {
    if (started) setRecent((all) => [started, ...all.filter((f) => f !== started)].slice(0, MAX_RECENT));
  }, [started]);

  const currentFile = queue?.entries[queue.position]?.file ?? null;
  const active = currentFile !== null && engine.midiFilePath === currentFile;
  const queuedNext = queue?.entries[queue.position + 1]?.queued === true;

  const latestStart = useRef(0);
  const latestLoaded = useRef(engine.midiFilePath);
  latestLoaded.current = engine.midiFilePath;

  /** Loads the song at the queue's position. `step` skips past broken ones. */
  async function start(next: PlayQueue, autoplay = autoNext, step?: 1 | -1) {
    const turn = ++latestStart.current;
    let position = next.position;
    let file = next.entries[position]?.file;
    while (file !== undefined && isTauri()) {
      const problem = (await checkSongs([file]).catch(() => null))?.[0];
      if (turn !== latestStart.current) return;
      if (!problem) break;
      toast(songProblemMessage(songName(file), problem));
      if (!step) return;
      position += step;
      file = next.entries[position]?.file;
    }
    if (file === undefined) return;
    setQueue({ ...next, position });
    if (isTauri()) void showOsd(autoplay ? "media-playback-start" : "media-playback-pause", songName(file)).catch(() => {});
    void engine.playPrepared(file, autoplay).then(() => setLoads((n) => n + 1));
  }

  function play(files: string[], index?: number) {
    if (files.length === 0) return;
    const first = index ?? (shuffle ? Math.floor(Math.random() * files.length) : 0);
    // Without an index this is the Play button, which always starts.
    void start(startQueue(files, shuffle, first, queue), index === undefined || autoNext);
  }

  function queueFiles(files: string[]) {
    const now = Date.now();
    setQueued({ id: QUEUE_ID, name: "Uploads", files, created: now, added: Object.fromEntries(files.map((file) => [file, now])) });
    select(QUEUE_ID);
    play(files, 0);
  }

  function clearQueued() {
    setQueued(null);
    latestStart.current++;
    setQueue(null);
  }

  function move(step: 1 | -1, autoplay = autoNext) {
    if (!queue || (!active && !(step === 1 && queuedNext))) return;
    const position = neighbour(queue.entries.length, queue.position, step, loop);
    if (position !== null) void start({ ...queue, position }, autoplay, step);
  }

  async function addToQueue(file: string) {
    const problem = isTauri() ? (await checkSongs([file]).catch(() => null))?.[0] : null;
    if (problem) return toast(songProblemMessage(songName(file), problem));
    setQueue((q) => enqueue(q, file, latestLoaded.current || undefined));
    if (isTauri()) void showOsd("media-playlist-append", `Queued · ${songName(file)}`).catch(() => {});
  }

  /** Points the queue and the history at a song's new place, or forgets it. */
  function forget(file: string, replacement: string | null) {
    setQueue((q) => (q ? replaceFile(q, file, replacement) : q));
    setRecent((all) =>
      all.includes(file) ? [...new Set(all.map((f) => (f === file ? replacement : f)))].filter((f): f is string => !!f) : all,
    );
  }

  function discard(file: string, replacement: string | null = null) {
    if (!isTauri() || !root || !file.startsWith(root)) return;
    forget(file, replacement);
    void discardSong(file).catch((e) => appendLog(String(e)));
  }

  function carrySettings(from: string, to: string) {
    if (from !== to && songSettings[from]) saveSongSettings(to, configFor(from));
  }

  /** Brings files into a playlist's folder; returns where each one landed. */
  async function adopt(files: string[], target: Playlist): Promise<{ from: string; to: string }[]> {
    const done: { from: string; to: string }[] = [];
    for (const file of files) {
      try {
        const to = isTauri() && target.id !== QUEUE_ID ? ((await importSong(file, target.id)) ?? file) : file;
        carrySettings(file, to);
        done.push({ from: file, to });
      } catch (e) {
        const problem = String(e);
        if (problem === "missing" || problem === "corrupt") toast(songProblemMessage(songName(file), problem));
        else toast(`Could not add "${songName(file)}": ${problem}`);
        appendLog(`Could not add ${file}: ${problem}`);
      }
    }
    return done;
  }

  /** Returns how many songs actually arrived. */
  async function addFiles(files: string[], targetId: string, index?: number): Promise<number> {
    const target = playlists.find((p) => p.id === targetId);
    if (!target) return 0;
    const names = new Set(target.files.map(songName));
    const fresh = files.filter((file) => {
      if (!names.has(songName(file))) return true;
      appendLog(`"${songName(file)}" is already in ${target.name}`);
      return false;
    });
    if (fresh.length === 0) return 0;
    if (!target.folder) {
      const added = (await adopt(fresh, target)).map((a) => a.to);
      setPlaylists((all) =>
        all.map((p) =>
          p.id === targetId
            ? { ...p, files: added.reduce((list, file, i) => insertAt(list, file, (index ?? p.files.length) + i), p.files) }
            : p,
        ),
      );
      return added.length;
    }
    const good: string[] = [];
    for (const file of fresh) {
      const problem = isTauri() ? (await checkSongs([file]))?.[0] : null;
      if (problem) toast(songProblemMessage(songName(file), problem));
      else good.push(file);
    }
    if (good.length === 0) return 0;
    try {
      await addToFolder(good, target.folder);
      const merged = mergeFolderFiles(target.files, await listMidiFiles(target.folder));
      const placed = merged.filter((f) => !target.files.includes(f));
      const others = merged.filter((f) => !placed.includes(f));
      reorder(targetId, placed.reduce((list, file, i) => insertAt(list, file, (index ?? list.length) + i), others));
      for (const to of placed) {
        const from = good.find((f) => songName(f) === songName(to));
        if (from) carrySettings(from, to);
      }
      return placed.length;
    } catch (e) {
      toast(`Could not copy into ${target.name}`);
      appendLog(String(e));
      return 0;
    }
  }

  async function addToPlaylist(file: string, targetId: string, index?: number): Promise<boolean> {
    const target = playlists.find((p) => p.id === targetId);
    if (!target) return false;
    if (target.files.some((f) => songName(f) === songName(file))) {
      toast(`"${songName(file)}" is already in ${target.name}`);
      return false;
    }
    const problem = isTauri() ? (await checkSongs([file]).catch(() => null))?.[0] : null;
    if (problem) {
      toast(songProblemMessage(songName(file), problem));
      return false;
    }
    return (await addFiles([file], targetId, index)) > 0;
  }

  function removeFromPlaylist(file: string, id: string) {
    const playlist = playlists.find((p) => p.id === id);
    if (!playlist || playlist.folder) return;
    reorder(id, playlist.files.filter((f) => f !== file));
    discard(file);
  }

  function deletePlaylist(id: string) {
    const playlist = playlists.find((p) => p.id === id);
    if (!playlist) return;
    setPlaylists((all) => all.filter((p) => p.id !== id));
    if (!playlist.folder) playlist.files.forEach((file) => discard(file));
  }

  function movePlaylist(id: string, onto: string) {
    setSaved((all) => {
      const list = withFavorites(all);
      const from = list.findIndex((p) => p.id === id);
      const to = list.findIndex((p) => p.id === onto);
      // Favorites stays first.
      return from > 0 && to >= 0 ? moveItem(list, from, Math.max(to, 1)) : all;
    });
  }

  function reorder(id: string, files: string[]) {
    const before = playlists.find((p) => p.id === id)?.files;
    setPlaylists((all) => all.map((p) => (p.id === id ? { ...p, files } : p)));
    if (!before || before.length === 0) return;
    setQueue((q) => (q && q.list.join("\n") === before.join("\n") ? changeList(q, files, shuffle) : q));
  }

  function toggleShuffle() {
    setShuffle(!shuffle);
    setQueue((q) => (q ? reshuffle(q, !shuffle) : q));
  }

  // Playlists from before HuMidi kept its own copies are brought in once.
  useEffect(() => {
    if (!isTauri()) return;
    void Promise.resolve(libraryDir())
      .then((dir) => setRoot(dir ?? ""))
      .catch((e) => appendLog(String(e)));
  }, []);
  const tried = useRef(new Set<string>());
  const outside = root
    ? kept.filter((p) => !p.folder).flatMap((p) => p.files.filter((f) => !f.startsWith(root)).map((f) => `${p.id}\n${f}`))
    : [];
  useEffect(() => {
    const todo = outside.filter((key) => !tried.current.has(key));
    if (todo.length === 0) return;
    todo.forEach((key) => tried.current.add(key));
    void (async () => {
      for (const key of todo) {
        const [id, file] = key.split("\n");
        const playlist = kept.find((p) => p.id === id);
        if (!playlist) continue;
        const [landed] = await adopt([file], playlist);
        if (!landed) continue;
        setSaved((all) =>
          withFavorites(all).map((p) => {
            if (p.id !== id) return p;
            const added = { ...p.added };
            if (added[file] !== undefined) added[landed.to] = added[file];
            delete added[file];
            return { ...p, added, files: p.files.map((f) => (f === file ? landed.to : f)) };
          }),
        );
        forget(file, landed.to);
      }
    })();
  }, [outside.join("\n")]);

  // Look over the playlist on screen when it changes and when the window is
  // returned to, which is when files are likely to have been moved or deleted.
  const onScreen = (playlists.find((p) => p.id === selectedId) ?? playlists[0])?.files ?? [];
  const [looked, setLooked] = useState(0);
  useEffect(() => {
    const again = () => setLooked((n) => n + 1);
    window.addEventListener("focus", again);
    return () => window.removeEventListener("focus", again);
  }, []);
  const reported = useRef(new Set<string>());
  useEffect(() => {
    if (!isTauri() || onScreen.length === 0) return;
    void Promise.resolve(checkSongs(onScreen))
      .then((found) => {
        const bad = Object.fromEntries(onScreen.flatMap((file, i) => (found?.[i] ? [[file, found[i] as string]] : [])));
        setProblems(bad);
        for (const [file, problem] of Object.entries(bad)) {
          if (!reported.current.has(file)) toast(songProblemMessage(songName(file), problem));
          reported.current.add(file);
        }
        onScreen.filter((file) => !bad[file]).forEach((file) => reported.current.delete(file));
      })
      .catch((e) => appendLog(String(e)));
  }, [onScreen.join("\n"), looked]);

  // Event listeners are registered once, so they call through this.
  const onSongEndRef = useRef(() => {});
  onSongEndRef.current = () => {
    if (!active) {
      // A file loaded on its own still hands over to what was queued after it.
      if (autoNext && queuedNext) move(1);
      return;
    }
    if (loop === "one" && queue) void start(queue, true);
    else if (autoNext) move(1);
  };
  const moveRef = useRef(move);
  moveRef.current = move;

  useEffect(() => {
    if (!isTauri()) return;
    const unlisten = [
      onEvent("auto_paused", () => onSongEndRef.current()),
      onEvent("hotkey_action_requested", (action) => {
        if (action === "next_song") moveRef.current(1);
        if (action === "prev_song") moveRef.current(-1);
      }),
    ];
    return () => {
      unlisten.forEach((p) => p.then((fn) => fn()));
    };
  }, []);

  // Compile ahead: while idle, as many songs as may be kept, from the current
  // one on; while playing only the next, so the compile does not compete with
  // note timing.
  const listed = playlists.find((p) => p.id === selectedId)?.files ?? queue?.list ?? [];
  const upcoming = queue && active ? neighbour(queue.entries.length, queue.position, 1, loop) : null;
  const playing = engine.isPlaying && !engine.isPaused;
  const following = queue && upcoming !== null ? queue.entries[upcoming].file : undefined;
  const from = Math.max(active && currentFile ? listed.indexOf(currentFile) : 0, 0);
  const near = [...listed.slice(from), ...listed.slice(0, from)].slice(0, prepareLimit);
  const wanted = playing ? (following ? [following] : []) : near;
  const wantedKey = wanted.join("\n");
  // Any change to the settings may change the compiled songs; unchanged ones are cache hits.
  const configKey = JSON.stringify([{ ...config, ...NO_AI_CURVES }, songSettings]);

  useEffect(() => {
    if (!isTauri() || !wantedKey) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      // Songs outside the window have made room, so they are no longer ready.
      if (!playing) {
        const keep = new Set(wantedKey.split("\n"));
        setStatus((s) => Object.fromEntries(Object.entries(s).filter(([file]) => keep.has(file))));
      }
      for (const file of wantedKey.split("\n")) {
        if (cancelled) return;
        setStatus((s) => (s[file] === "ready" ? s : { ...s, [file]: "preparing" }));
        try {
          await prepareSong({ ...configFor(file), ...NO_AI_CURVES }, file);
          setStatus((s) => ({ ...s, [file]: "ready" }));
        } catch (e) {
          setStatus((s) => ({ ...s, [file]: "failed" }));
          appendLog(`Could not prepare ${songName(file)}: ${String(e)}`);
        }
      }
    }, PREPARE_DELAY_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [wantedKey, configKey, loads, configFor, appendLog]);

  const value: PlaylistContextValue = {
    playlists,
    setPlaylists,
    selectedId,
    select,
    shuffle,
    toggleShuffle,
    loop,
    cycleLoop: () => setLoop(LOOP_MODES[(LOOP_MODES.indexOf(loop) + 1) % LOOP_MODES.length]),
    prepareLimit,
    setPrepareLimit: (limit) => setStoredLimit(clampLimit(limit)),
    autoNext,
    toggleAutoNext: () => setAutoNext(!autoNext),
    active,
    currentFile: active ? currentFile : null,
    status,
    play,
    next: () => move(1),
    previous: () => move(-1),
    reorder,
    queueFiles,
    clearQueued,
    queueNow: currentFile,
    upNext: queue ? queue.entries.slice(queue.position + 1).map((e, i) => ({ ...e, position: queue.position + 1 + i })) : [],
    queuedPlayed: queue
      ? queue.entries.slice(0, Math.max(queue.position, 0)).flatMap((e, position) => (e.queued ? [{ file: e.file, position }] : []))
      : [],
    jump: (position) => {
      if (queue) void start({ ...queue, position });
    },
    recent,
    dropOver,
    setDropOver,
    addToQueue,
    removeFromQueue: (position) => setQueue((q) => (q ? removeEntry(q, position) : q)),
    canSkip: active || queuedNext,
    addFiles,
    addToPlaylist,
    removeFromPlaylist,
    deletePlaylist,
    movePlaylist,
    problems,
  };

  return <PlaylistContext.Provider value={value}>{children}</PlaylistContext.Provider>;
}

export function usePlaylist() {
  const ctx = useContext(PlaylistContext);
  if (!ctx) throw new Error("usePlaylist must be used within PlaylistProvider");
  return ctx;
}
