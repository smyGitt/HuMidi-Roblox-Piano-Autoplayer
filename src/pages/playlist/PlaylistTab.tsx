import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { createPortal } from "react-dom";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import {
  DotsSixVerticalIcon,
  FastForwardIcon,
  FolderPlusIcon,
  PlayIcon,
  PlusIcon,
  RepeatIcon,
  RepeatOnceIcon,
  ShuffleIcon,
  TrashIcon,
  MinusCircleIcon,
  MusicNoteIcon,
} from "@phosphor-icons/react";
import { Button } from "../../components/Button";
import { SongSettingsButton } from "../../components/SongSettingsButton";
import { addToFolder, isTauri, listMidiFiles, midiDurations } from "../../lib/tauri";
import { formatTime } from "../../components/TransportBar";
import { insertAt, mergeFolderFiles, moveItem, songName, type Playlist } from "../../lib/playlist";
import { useLog } from "../../state/LogContext";
import { usePlaybackConfig } from "../../state/PlaybackConfigContext";
import { usePlaylist } from "../../state/PlaylistContext";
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
  const { playlists, setPlaylists, selectedId, select, shuffle, toggleShuffle, loop, cycleLoop, autoNext, toggleAutoNext, currentFile, status, play, reorder } =
    usePlaylist();
  const { appendLog } = useLog();
  const { songSettings, saveSongSettings, configFor } = usePlaybackConfig();
  const selected = playlists.find((p) => p.id === selectedId) ?? playlists[0];
  // Seconds per file; null when a file could not be read.
  const [durations, setDurations] = useState<Record<string, number | null>>({});
  const filesKey = selected?.files.join("\n") ?? "";
  useEffect(() => {
    if (!isTauri()) return;
    const missing = (selected?.files ?? []).filter((file) => !(file in durations));
    if (missing.length === 0) return;
    midiDurations(missing)
      .then((found) =>
        setDurations((all) => ({ ...all, ...Object.fromEntries(missing.map((file, i) => [file, found[i]])) })),
      )
      .catch((e) => appendLog(String(e)));
  }, [filesKey]);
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

  function move(from: number, to: number) {
    const files = moveItem(selected.files, from, to);
    if (files !== selected.files) reorder(selected.id, files);
  }

  // Pointer events rather than HTML drag and drop, which the Tauri window
  // intercepts for file drops.
  function startDrag(event: PointerEvent, from: number) {
    if (event.button !== 0) return;
    event.preventDefault();
    const source = selected.id;
    const file = selected.files[from];
    let to = from;
    let hovered: string | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const name = songName(file);
    setDrag({ source, from, to, over: null, name });

    const under = (e: globalThis.PointerEvent) => {
      const node = document.elementFromPoint(e.clientX, e.clientY);
      return {
        row: node?.closest<HTMLElement>("[data-song-index]"),
        list: node?.closest<HTMLElement>("[data-playlist-id]")?.dataset.playlistId,
        detail: node?.closest(".playlist__detail"),
      };
    };
    const onMove = (e: globalThis.PointerEvent) => {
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
    };
    const finish = (e: globalThis.PointerEvent) => {
      stopDrag.current();
      setDrag(null);
      if (e.type !== "pointerup") return;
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
    };
    stopDrag.current = () => {
      clearTimeout(timer);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", finish);
      window.removeEventListener("pointercancel", finish);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", finish);
    window.addEventListener("pointercancel", finish);
  }

  /** Moves a song to another playlist. Files in a folder are never deleted, so from there it is a copy. */
  async function transfer(file: string, sourceId: string, target: Playlist, index: number) {
    const source = latest.current.playlists.find((p) => p.id === sourceId);
    if (!source) return;
    let placed = file;
    try {
      if (target.folder) {
        if ((await addToFolder([file], target.folder)) > 0) {
          appendLog(`"${songName(file)}" is already in ${target.name}`);
          return;
        }
        const listed = await listMidiFiles(target.folder);
        const merged = mergeFolderFiles(target.files, listed);
        placed = merged.find((f) => !target.files.includes(f) && songName(f) === songName(file)) ?? file;
        reorder(target.id, insertAt(merged, placed, index));
        // The copy is a new file; give it the settings of the one it came from.
        if (songSettings[file]) saveSongSettings(placed, configFor(file));
      } else {
        update(target.id, { files: insertAt(target.files, file, index) });
      }
    } catch (e) {
      appendLog(String(e));
      return;
    }
    if (source.folder) appendLog(`Copied "${songName(file)}"; it stays in the ${source.name} folder`);
    else update(source.id, { files: source.files.filter((f) => f !== file) });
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

  function add(playlist: Omit<Playlist, "id">) {
    const id = crypto.randomUUID();
    setPlaylists((all) => [...all, { id, ...playlist }]);
    select(id);
  }

  async function addFolder() {
    if (!isTauri()) return;
    const folder = await openDialog({ directory: true });
    if (typeof folder !== "string") return;
    try {
      add({ name: folder.split(/[\\/]/).pop() || folder, folder, files: await listMidiFiles(folder) });
    } catch (e) {
      appendLog(String(e));
    }
  }

  async function addFiles(playlist: Playlist) {
    if (!isTauri()) return;
    const picked = await openDialog({ multiple: true, filters: [{ name: "MIDI", extensions: ["mid", "midi"] }] });
    if (!picked) return;
    const fresh = picked.filter((file) => !playlist.files.includes(file));
    update(playlist.id, { files: [...playlist.files, ...fresh] });
  }

  async function addDropped(playlist: Playlist, files: string[]) {
    if (!playlist.folder) {
      const fresh = files.filter((file) => !playlist.files.includes(file));
      update(playlist.id, { files: [...playlist.files, ...fresh] });
      return;
    }
    // A folder playlist shows what its folder holds, so the files go in there.
    try {
      const skipped = await addToFolder(files, playlist.folder);
      if (skipped > 0) appendLog(`${skipped} file(s) already in the folder were left as they were`);
      reorder(playlist.id, mergeFolderFiles(playlist.files, await listMidiFiles(playlist.folder)));
    } catch (e) {
      appendLog(String(e));
    }
  }

  // Registered once; the ref keeps it on the playlist that is open now.
  const dropRef = useRef<DropHandler>(() => false);
  dropRef.current = (files) => {
    if (!selected) return false;
    void addDropped(selected, files);
    return true;
  };
  useEffect(() => setDropTarget((files) => dropRef.current(files)), []);

  // Keeps the selection explicit (it decides what gets compiled ahead) and
  // picks up files added to or removed from a folder since last time.
  useEffect(() => {
    if (!selected) return;
    select(selected.id);
    setQuery("");
    if (!selected.folder || !isTauri()) return;
    listMidiFiles(selected.folder)
      .then((files) => {
        const merged = mergeFolderFiles(selected.files, files);
        if (merged.join("\n") !== selected.files.join("\n")) reorder(selected.id, merged);
      })
      .catch((e) => appendLog(String(e)));
  }, [selected?.id]);

  const LoopGlyph = loop === "one" ? RepeatOnceIcon : RepeatIcon;

  return (
    <div className="playlist">
      {drag?.pointer &&
        createPortal(
          <div className="playlist__ghost" style={{ left: drag.pointer.x, top: drag.pointer.y }} aria-hidden>
            <MusicNoteIcon weight="fill" />
            <span>{drag.name}</span>
          </div>,
          document.body,
        )}
      <div className="playlist__lists">
        {playlists.map((p) => (
          <Button
            key={p.id}
            variant="item"
            data-playlist-id={p.id}
            title={p.name}
            className={drag && drag.over === p.id && drag.source !== p.id ? "playlist__list--drop" : undefined}
            active={p.id === selected?.id}
            onClick={() => select(p.id)}
          >
            {p.name}
          </Button>
        ))}
        <Button onClick={() => add({ name: `Playlist ${playlists.length + 1}`, files: [] })}>
          <PlusIcon weight="fill" /> New playlist
        </Button>
        <Button onClick={() => void addFolder()}>
          <FolderPlusIcon weight="fill" /> Open folder
        </Button>
      </div>

      {!selected ? (
        <p className="playlist__empty">No playlists yet. Create one, or open a folder of .mid files.</p>
      ) : (
        <div className="playlist__detail">
          <div className="playlist__toolbar">
            <input
              className="field playlist__name"
              aria-label="Playlist name"
              value={selected.name}
              onChange={(e) => update(selected.id, { name: e.target.value })}
            />
            <Button variant="accent" disabled={selected.files.length === 0} onClick={() => play(selected.files)}>
              <PlayIcon weight="fill" /> Play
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
            {!selected.folder && (
              <Button variant="icon" subtle title="Add .mid files" onClick={() => void addFiles(selected)}>
                <PlusIcon weight="fill" />
              </Button>
            )}
            <Button
              variant="icon"
              subtle
              title="Delete playlist (your .mid files are kept)"
              onClick={() => {
                setPlaylists((all) => all.filter((p) => p.id !== selected.id));
                select(null);
              }}
            >
              <TrashIcon weight="fill" />
            </Button>
          </div>

          {selected.folder && <p className="playlist__folder">{selected.folder}</p>}
          {selected.files.length > 0 && (
            <p className="playlist__folder" title="At 100% tempo">
              {selected.files.length} {selected.files.length === 1 ? "song" : "songs"}
              {counted && ` · ${formatTime(total)} total`}
            </p>
          )}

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
                className={`playlist__song${file === currentFile ? " playlist__song--current" : ""}${dragClass(index)}`}
              >
                <button
                  type="button"
                  className="playlist__handle"
                  aria-label={`Reorder ${songName(file)}`}
                  title={needle ? "Clear the search to reorder" : "Drag to reorder (or use the arrow keys)"}
                  disabled={needle !== ""}
                  onPointerDown={(e) => startDrag(e, index)}
                  onKeyDown={(e) => onHandleKey(e, index)}
                >
                  <DotsSixVerticalIcon weight="fill" />
                </button>
                <button type="button" className="playlist__title" title={songName(file)} onClick={() => play(selected.files, index)}>
                  <span className="playlist__number">{index + 1}</span>
                  <span className="playlist__song-name">{songName(file)}</span>
                </button>
                <SongSettingsButton path={file} />
                <span className="playlist__duration">
                  {durations[file] != null ? formatTime(durations[file]) : ""}
                </span>
                <span className="playlist__status">{status[file] ? STATUS_TEXT[status[file]] : ""}</span>
                {!selected.folder && (
                  <Button
                    variant="icon"
                    subtle
                    size="sm"
                    title="Remove from playlist"
                    onClick={() => update(selected.id, { files: selected.files.filter((f) => f !== file) })}
                  >
                    <MinusCircleIcon weight="fill" />
                  </Button>
                )}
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
