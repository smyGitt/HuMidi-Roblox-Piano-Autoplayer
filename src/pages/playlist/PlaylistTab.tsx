import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { createPortal } from "react-dom";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import {
  DotsSixVerticalIcon,
  FastForwardIcon,
  ImageIcon,
  PlayIcon,
  FilePlusIcon,
  RepeatIcon,
  RepeatOnceIcon,
  ShuffleIcon,
  TrashIcon,
  MusicNoteIcon,
} from "@phosphor-icons/react";
import { Button } from "../../components/Button";
import { NumberInput } from "../../components/Field";
import { SongSettingsButton } from "../../components/SongSettingsButton";
import { useSongMenu } from "../../components/useSongMenu";
import { useDurations } from "../../state/useDurations";
import { PlaylistCover } from "../../components/PlaylistCover";
import { pickCover } from "../../lib/coverImage";
import { isTauri, listMidiFiles } from "../../lib/tauri";
import { formatTime } from "../../components/TransportBar";
import { pointerDrag } from "../../lib/pointerDrag";
import { toast } from "../../lib/toast";
import { FAVORITES_ID, formatDate, mergeFolderFiles, moveItem, songName, type Playlist } from "../../lib/playlist";
import { useLog } from "../../state/LogContext";
import { MAX_PREPARE_LIMIT, usePlaylist } from "../../state/PlaylistContext";
import { setDropTarget, type DropHandler } from "../../lib/dropTarget";
import "./playlist.css";

const STATUS_TEXT = { preparing: "Preparing…", ready: "Ready", failed: "Failed" };
export const OPEN_PLAYLIST_DELAY_MS = 400;

interface Drag {
  source: string;
  from: number;
  /** Position in the playlist on screen. */
  to: number;
  /** The playlist name under the pointer, if any. */
  over: string | null;
  name: string;
  /** Where the pointer is; unset until it has moved, so a plain click shows nothing. */
  pointer?: { x: number; y: number };
}

export function PlaylistTab() {
  const { playlists, setPlaylists, selectedId, select, shuffle, toggleShuffle, loop, cycleLoop, autoNext, toggleAutoNext, currentFile, status, prepareLimit, setPrepareLimit, play, reorder, setDropOver, addToPlaylist, addFiles, removeFromPlaylist, deletePlaylist, problems } =
    usePlaylist();
  const songMenu = useSongMenu();
  const { appendLog } = useLog();
  const selected = playlists.find((p) => p.id === selectedId) ?? playlists[0];
  const durations = useDurations(selected?.files ?? []);
  const counted = (selected?.files ?? []).every((file) => file in durations);
  const total = (selected?.files ?? []).reduce((sum, file) => sum + (durations[file] ?? 0), 0);
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  // Songs keep their real position, which is what playing one needs.
  const shown = (selected?.files ?? [])
    .map((file, index) => ({ file, index }))
    .filter(({ file }) => songName(file).toLowerCase().includes(needle));
  const [drag, setDrag] = useState<Drag | null>(null);
  // A drag outlives renders (it can switch playlists), so it reads these.
  const latest = useRef({ playlists, selected });
  latest.current = { playlists, selected };
  const stopDrag = useRef<() => void>(() => {});
  useEffect(() => () => stopDrag.current(), []);
  const hovering = drag && drag.over !== drag.source ? drag.over : null;
  useEffect(() => setDropOver(hovering), [hovering]);
  useEffect(() => () => setDropOver(null), []);

  function move(from: number, to: number) {
    const files = moveItem(selected.files, from, to);
    if (files !== selected.files) reorder(selected.id, files);
  }

  // Pointer events rather than HTML drag and drop, which the Tauri window
  // intercepts for file drops.
  function startDrag(event: PointerEvent, from: number) {
    // A dialog opened from this row still sends its events here (React portals).
    if (needle || !event.currentTarget.contains(event.target as Node)) return;
    // The row's own controls are pressed, not dragged.
    if ((event.target as Element).closest("button:not(.playlist__title):not(.playlist__handle)")) return;
    const source = selected.id;
    const file = selected.files[from];
    let to = from;
    let hovered: string | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const name = songName(file);

    const under = (e: globalThis.PointerEvent) => {
      const node = document.elementFromPoint(e.clientX, e.clientY);
      return {
        row: node?.closest<HTMLElement>("[data-song-index]"),
        list: node?.closest<HTMLElement>("[data-playlist-id]")?.dataset.playlistId,
        detail: node?.closest(".playlist__detail"),
      };
    };
    const stop = pointerDrag(event, {
      onMove: (e) => {
        const { row, list, detail } = under(e);
        const shownList = latest.current.selected;
        // Resting on another playlist opens it, so the song can be placed there.
        if (list !== hovered) {
          hovered = list;
          clearTimeout(timer);
          if (list && list !== shownList.id) {
            timer = setTimeout(() => {
              to = latest.current.playlists.find((p) => p.id === list)?.files.length ?? 0;
              select(list);
            }, OPEN_PLAYLIST_DELAY_MS);
          }
        }
        if (row) {
          row.scrollIntoView?.({ block: "nearest" });
          to = Number(row.dataset.songIndex);
        } else if (detail && shownList.id !== source) {
          to = shownList.files.length;
        }
        setDrag({ source, from, to, over: list ?? null, name, pointer: { x: e.clientX, y: e.clientY } });
      },
      onEnd: (e, dropped) => {
        clearTimeout(timer);
        setDrag(null);
        if (!dropped) return;
        const { list, detail } = under(e);
        const { playlists: all, selected: shownList } = latest.current;
        // Let go on a playlist's name: at its end. Otherwise into the one on screen.
        const target = all.find((p) => p.id === (list ?? shownList.id));
        if (!target) return;
        if (target.id === source) {
          if (shownList.id === source && !list) move(from, to);
        } else if (list) {
          void transfer(file, source, target, target.files.length);
        } else if (detail) {
          void transfer(file, source, target, to);
        }
      },
    });
    stopDrag.current = () => {
      clearTimeout(timer);
      stop();
    };
  }

  /** Moves a song to another playlist. Files in a folder are never deleted, so from there it is a copy. */
  async function transfer(file: string, sourceId: string, target: Playlist, index: number) {
    const source = latest.current.playlists.find((p) => p.id === sourceId);
    if (!source || !(await addToPlaylist(file, target.id, index))) return;
    if (source.folder) appendLog(`Copied "${songName(file)}"; it stays in the ${source.name} folder`);
    else removeFromPlaylist(file, source.id);
  }

  function onHandleKey(event: KeyboardEvent, index: number) {
    const step = event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" ? 1 : 0;
    if (!step) return;
    event.preventDefault();
    move(index, index + step);
  }

  function dragClass(index: number) {
    if (!drag || drag.over) return "";
    // In another playlist the song is not in the list yet: mark the gap it will take.
    if (drag.source !== selected.id) {
      if (index === drag.to) return " playlist__song--drop-above";
      return drag.to === selected.files.length && index === drag.to - 1 ? " playlist__song--drop-below" : "";
    }
    if (index === drag.from) return " playlist__song--dragged";
    if (index !== drag.to) return "";
    return drag.to < drag.from ? " playlist__song--drop-above" : " playlist__song--drop-below";
  }

  function update(id: string, patch: Partial<Playlist>) {
    setPlaylists((all) => all.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  }

  async function chooseCover(playlist: Playlist) {
    if (!isTauri()) return;
    try {
      const cover = await pickCover();
      if (cover) update(playlist.id, { cover });
    } catch (e) {
      appendLog(String(e));
    }
  }

  async function pickFiles(playlist: Playlist) {
    if (!isTauri()) return;
    const picked = await openDialog({ multiple: true, filters: [{ name: "MIDI", extensions: ["mid", "midi"] }] });
    if (picked) await addFiles(picked, playlist.id);
  }

  // Registered once; the ref keeps it on the playlist that is open now.
  const dropRef = useRef<DropHandler>(() => false);
  dropRef.current = (files) => {
    if (!selected) return false;
    void addFiles(files, selected.id);
    return true;
  };
  useEffect(() => setDropTarget((files) => dropRef.current(files)), []);

  // Keeps the selection explicit (it decides what gets compiled ahead) and
  // picks up files added to or removed from a folder since last time.
  useEffect(() => {
    if (!selected) return;
    select(selected.id);
    setQuery("");
    refreshRef.current();
  }, [selected?.id]);

  /** Re-reads a folder playlist's folder, and says so when songs have gone. */
  const refreshRef = useRef(() => {});
  refreshRef.current = () => {
    if (!selected?.folder || !isTauri()) return;
    const { id, name, files: before } = selected;
    listMidiFiles(selected.folder)
      .then((files) => {
        const merged = mergeFolderFiles(before, files);
        if (merged.join("\n") === before.join("\n")) return;
        const gone = before.filter((file) => !merged.includes(file));
        if (gone.length === 1) toast(`"${songName(gone[0])}" is no longer in the ${name} folder.`);
        else if (gone.length > 1) toast(`${gone.length} songs are no longer in the ${name} folder.`);
        reorder(id, merged);
      })
      .catch(() => toast(`The folder of ${name} cannot be read.`));
  };
  useEffect(() => {
    const again = () => refreshRef.current();
    window.addEventListener("focus", again);
    return () => window.removeEventListener("focus", again);
  }, []);

  const favorite = selected?.id === FAVORITES_ID;
  const LoopGlyph = loop === "one" ? RepeatOnceIcon : RepeatIcon;

  return (
    <div className="playlist">
      {songMenu.element}
      {drag?.pointer &&
        createPortal(
          <div className="playlist__ghost" style={{ left: drag.pointer.x, top: drag.pointer.y }} aria-hidden>
            <MusicNoteIcon weight="fill" />
            <span>{drag.name}</span>
          </div>,
          document.body,
        )}
      {!selected ? (
        <p className="playlist__empty">No playlists yet. Create one, or open a folder of .mid files.</p>
      ) : (
        <div className="playlist__detail">
          <div className="playlist__header">
            <div
              className="playlist__banner"
              style={selected.cover ? { backgroundImage: `url("${selected.cover}")` } : undefined}
              aria-hidden
            />
            <button
              type="button"
              className="playlist__cover-button"
              aria-label="Change cover"
              title="Change cover"
              onClick={() => void chooseCover(selected)}
            >
              <PlaylistCover cover={selected.cover} favorite={favorite} className="cover--hero" />
              <span className="playlist__cover-hint">
                <ImageIcon weight="fill" />
              </span>
            </button>
            <div className="playlist__heading">
              <input
                className="playlist__name"
                aria-label="Playlist name"
                value={selected.name}
                onChange={(e) => update(selected.id, { name: e.target.value })}
              />
              <input
                className="playlist__description"
                aria-label="Playlist description"
                placeholder="Add a description"
                maxLength={200}
                value={selected.description ?? ""}
                onChange={(e) => update(selected.id, { description: e.target.value })}
              />
              {selected.folder && <p className="playlist__folder">{selected.folder}</p>}
              <p className="playlist__folder" title="At 100% tempo">
                {selected.files.length} {selected.files.length === 1 ? "song" : "songs"}
                {counted && selected.files.length > 0 && ` · ${formatTime(total)} total`}
                {selected.created !== undefined && ` · Created ${formatDate(selected.created)}`}
              </p>
              {selected.cover && (
                <button type="button" className="playlist__link" onClick={() => update(selected.id, { cover: undefined })}>
                  Remove cover
                </button>
              )}
            </div>
          </div>

          <div className="playlist__toolbar">
            <Button
              variant="icon"
              className="playlist__play"
              aria-label="Play"
              title="Play"
              disabled={selected.files.length === 0}
              onClick={() => play(selected.files)}
            >
              <PlayIcon weight="fill" />
            </Button>
            <Button variant="icon" subtle active={shuffle} title={shuffle ? "Shuffle: on" : "Shuffle: off"} onClick={toggleShuffle}>
              <ShuffleIcon weight="fill" />
            </Button>
            <Button variant="icon" subtle active={loop !== "off"} title={`Loop: ${loop}`} onClick={cycleLoop}>
              <LoopGlyph weight="fill" />
            </Button>
            <Button variant="icon" subtle active={autoNext} title={autoNext ? "Autoplay: on" : "Autoplay: off"} onClick={toggleAutoNext}>
              <FastForwardIcon weight="fill" />
            </Button>
            <label className="playlist__preload" title="How many songs are prepared ahead and kept in memory. Higher switches songs faster but uses more RAM.">
              Preload
              <NumberInput min={1} max={MAX_PREPARE_LIMIT} value={prepareLimit} onChange={(e) => setPrepareLimit(Number(e.target.value))} />
            </label>
            {!selected.folder && (
              <Button variant="icon" subtle title="Add .mid files" onClick={() => void pickFiles(selected)}>
                <FilePlusIcon weight="fill" />
              </Button>
            )}
            <Button
              variant="icon"
              subtle
              disabled={favorite}
              title={favorite ? "Favorites cannot be deleted" : "Delete playlist (your original .mid files are kept)"}
              onClick={() => {
                deletePlaylist(selected.id);
                select(null);
              }}
            >
              <TrashIcon weight="fill" />
            </Button>
          </div>

          {selected.files.length > 0 && (
            <input
              type="search"
              className="field playlist__search"
              aria-label="Search songs"
              placeholder="Search songs"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === "Escape" && setQuery("")}
            />
          )}

          <ol className="playlist__songs">
            {shown.map(({ file, index }) => (
              <li
                key={file}
                data-song-index={index}
                className={`playlist__song${file === currentFile ? " playlist__song--current" : ""}${songMenu.openFile === file ? " playlist__song--menu" : ""}${dragClass(index)}`}
                onPointerDown={(e) => startDrag(e, index)}
                onContextMenu={(e) => {
                  if (e.currentTarget.contains(e.target as Node)) songMenu.open(e, file, selected.id);
                }}
              >
                <button
                  type="button"
                  className="playlist__handle playlist__hover"
                  aria-label={`Reorder ${songName(file)}`}
                  title={needle ? "Clear the search to reorder" : "Drag the row to reorder (or use the arrow keys)"}
                  disabled={needle !== ""}
                  onKeyDown={(e) => onHandleKey(e, index)}
                >
                  <DotsSixVerticalIcon weight="fill" />
                </button>
                <button type="button" className="playlist__title" title={songName(file)} onClick={() => play(selected.files, index)}>
                  <span className="playlist__number">{index + 1}</span>
                  <span className="playlist__song-name">{songName(file)}</span>
                </button>
                <span className="playlist__added playlist__hover" title="Added to HuMidi">
                  {formatDate(selected.added?.[file])}
                </span>
                <span
                  className={`playlist__status${problems[file] ? " playlist__status--broken" : status[file] === "failed" ? "" : " playlist__hover"}`}
                >
                  {problems[file] ? (problems[file] === "missing" ? "Missing" : "Corrupt") : status[file] ? STATUS_TEXT[status[file]] : ""}
                </span>
                <SongSettingsButton path={file} />
                <span className="playlist__duration">
                  {durations[file] != null ? formatTime(durations[file]) : ""}
                </span>
                <button
                  type="button"
                  className="playlist__more playlist__hover"
                  aria-label={`Options for ${songName(file)}`}
                  title="More options"
                  onClick={(e) => songMenu.open(e, file, selected.id)}
                >
                  ⋯
                </button>
              </li>
            ))}
          </ol>
          {selected.files.length === 0 && <p className="playlist__empty">This playlist is empty.</p>}
          {selected.files.length > 0 && shown.length === 0 && <p className="playlist__empty">No songs match.</p>}
        </div>
      )}
    </div>
  );
}
