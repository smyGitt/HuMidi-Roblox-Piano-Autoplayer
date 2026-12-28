import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { isTauri, onEvent, prepareSong, showOsd } from "../lib/tauri";
import { LOOP_MODES, neighbour, parsePlaylists, playOrder, songName, type LoopMode, type Playlist } from "../lib/playlist";
import { useLog } from "./LogContext";
import { usePlaybackConfig } from "./PlaybackConfigContext";
import { NO_AI_CURVES, usePlaybackEngine } from "./PlaybackEngineContext";
import { parseBoolean, parseOneOf } from "./persistedParsers";
import { usePersistedState } from "./usePersistedState";

/** Settings are often dragged; wait for them to settle before compiling. */
const PREPARE_DELAY_MS = 800;
const QUEUE_ID = "upload-queue";

export type SongStatus = "preparing" | "ready" | "failed";

interface Queue {
  files: string[];
  order: number[];
  position: number;
}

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
}

const PlaylistContext = createContext<PlaylistContextValue | null>(null);

export function PlaylistProvider({ children }: { children: ReactNode }) {
  const engine = usePlaybackEngine();
  const { config } = usePlaybackConfig();
  const { appendLog } = useLog();
  const [saved, setSaved] = usePersistedState<Playlist[]>("playlists", [], { parse: parsePlaylists });
  const [queued, setQueued] = useState<Playlist | null>(null);
  // The temporary queue is listed and edited like a playlist, but kept in memory.
  const playlists = queued ? [...saved, queued] : saved;
  function setPlaylists(update: (current: Playlist[]) => Playlist[]) {
    setSaved((all) => update(all).filter((p) => p.id !== QUEUE_ID));
    setQueued((q) => (q ? (update([q]).find((p) => p.id === QUEUE_ID) ?? null) : null));
  }
  const [shuffle, setShuffle] = usePersistedState("playlist_shuffle", false, { parse: parseBoolean });
  const [loop, setLoop] = usePersistedState<LoopMode>("playlist_loop", "off", { parse: parseOneOf(LOOP_MODES) });
  const [autoNext, setAutoNext] = usePersistedState("playlist_auto_next", true, { parse: parseBoolean });
  const [selectedId, select] = useState<string | null>(null);
  const [queue, setQueue] = useState<Queue | null>(null);
  const [status, setStatus] = useState<Record<string, SongStatus>>({});

  const currentFile = queue ? queue.files[queue.order[queue.position]] : null;
  const active = currentFile !== null && engine.midiFilePath === currentFile;

  function start(files: string[], order: number[], position: number, autoplay = autoNext) {
    setQueue({ files, order, position });
    const file = files[order[position]];
    if (isTauri()) void showOsd(autoplay ? "media-playback-start" : "media-playback-pause", songName(file)).catch(() => {});
    void engine.playPrepared(file, autoplay);
  }

  function play(files: string[], index?: number) {
    if (files.length === 0) return;
    const first = index ?? (shuffle ? Math.floor(Math.random() * files.length) : 0);
    const order = playOrder(files.length, shuffle, first);
    // Without an index this is the Play button, which always starts.
    start(files, order, shuffle ? 0 : first, index === undefined || autoNext);
  }

  function queueFiles(files: string[]) {
    setQueued({ id: QUEUE_ID, name: "Upload queue", files });
    select(QUEUE_ID);
    play(files, 0);
  }

  function clearQueued() {
    setQueued(null);
    setQueue((q) => (q && queued && q.files.join("\n") === queued.files.join("\n") ? null : q));
  }

  function move(step: 1 | -1) {
    if (!queue || !active) return;
    const position = neighbour(queue.files.length, queue.position, step, loop);
    if (position !== null) start(queue.files, queue.order, position);
  }

  function reorder(id: string, files: string[]) {
    const before = playlists.find((p) => p.id === id)?.files;
    setPlaylists((all) => all.map((p) => (p.id === id ? { ...p, files } : p)));
    if (!queue || !before || queue.files.join("\n") !== before.join("\n")) return;
    const current = queue.files[queue.order[queue.position]];
    // Shuffled: keep the drawn order of songs. Otherwise follow the new list.
    const order = shuffle ? queue.order.map((i) => files.indexOf(queue.files[i])) : files.map((_, i) => i);
    setQueue({ files, order, position: order.indexOf(files.indexOf(current)) });
  }

  function toggleShuffle() {
    setShuffle(!shuffle);
    if (!queue) return;
    // Reorder what is queued without interrupting the current song.
    const index = queue.order[queue.position];
    const order = playOrder(queue.files.length, !shuffle, index);
    setQueue({ ...queue, order, position: order.indexOf(index) });
  }

  // Event listeners are registered once, so they call through this.
  const onSongEndRef = useRef(() => {});
  onSongEndRef.current = () => {
    if (!queue || !active) return;
    if (loop === "one") start(queue.files, queue.order, queue.position, true);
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

  // Compile ahead: the whole list while idle, only the next song while playing
  // so the compile does not compete with note timing.
  const listed = playlists.find((p) => p.id === selectedId)?.files ?? queue?.files ?? [];
  const upcoming = queue && active ? neighbour(queue.files.length, queue.position, 1, loop) : null;
  const playing = engine.isPlaying && !engine.isPaused;
  const wanted = playing ? (queue && upcoming !== null ? [queue.files[queue.order[upcoming]]] : []) : listed;
  const wantedKey = wanted.join("\n");
  // Any change to the settings may change the compiled songs; unchanged ones are cache hits.
  const configKey = JSON.stringify({ ...config, ...NO_AI_CURVES });
  const configRef = useRef(config);
  configRef.current = config;

  useEffect(() => {
    if (!isTauri() || !wantedKey) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      for (const file of wantedKey.split("\n")) {
        if (cancelled) return;
        setStatus((s) => (s[file] === "ready" ? s : { ...s, [file]: "preparing" }));
        try {
          await prepareSong({ ...configRef.current, ...NO_AI_CURVES }, file);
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
  }, [wantedKey, configKey, appendLog]);

  const value: PlaylistContextValue = {
    playlists,
    setPlaylists,
    selectedId,
    select,
    shuffle,
    toggleShuffle,
    loop,
    cycleLoop: () => setLoop(LOOP_MODES[(LOOP_MODES.indexOf(loop) + 1) % LOOP_MODES.length]),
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
  };

  return <PlaylistContext.Provider value={value}>{children}</PlaylistContext.Provider>;
}

export function usePlaylist() {
  const ctx = useContext(PlaylistContext);
  if (!ctx) throw new Error("usePlaylist must be used within PlaylistProvider");
  return ctx;
}
