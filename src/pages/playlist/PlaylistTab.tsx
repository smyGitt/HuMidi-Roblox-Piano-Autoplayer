import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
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
} from "@phosphor-icons/react";
import { Button } from "../../components/Button";
import { addToFolder, isTauri, listMidiFiles, midiDurations } from "../../lib/tauri";
import { formatTime } from "../../components/TransportBar";
import { mergeFolderFiles, moveItem, songName, type Playlist } from "../../lib/playlist";
import { useLog } from "../../state/LogContext";
import { usePlaylist } from "../../state/PlaylistContext";
import { setDropTarget, type DropHandler } from "../../lib/dropTarget";
import "./playlist.css";

const STATUS_TEXT = { preparing: "Preparing…", ready: "Ready", failed: "Failed" };

export function PlaylistTab() {
  const { playlists, setPlaylists, selectedId, select, shuffle, toggleShuffle, loop, cycleLoop, autoNext, toggleAutoNext, currentFile, status, play, reorder } =
    usePlaylist();
  const { appendLog } = useLog();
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
  const [drag, setDrag] = useState<{ from: number; to: number } | null>(null);

  function move(from: number, to: number) {
    const files = moveItem(selected.files, from, to);
    if (files !== selected.files) reorder(selected.id, files);
  }

  // Pointer events rather than HTML drag and drop, which the Tauri window
  // intercepts for file drops.
  function startDrag(event: PointerEvent, from: number) {
    if (event.button !== 0) return;
    event.preventDefault();
    let to = from;
    setDrag({ from, to });
    const onMove = (e: globalThis.PointerEvent) => {
      const row = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>("[data-song-index]");
      if (!row) return;
      row.scrollIntoView?.({ block: "nearest" });
      to = Number(row.dataset.songIndex);
      setDrag({ from, to });
    };
    const finish = (e: globalThis.PointerEvent) => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", finish);
      window.removeEventListener("pointercancel", finish);
      setDrag(null);
      if (e.type === "pointerup") move(from, to);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", finish);
    window.addEventListener("pointercancel", finish);
  }

  function onHandleKey(event: KeyboardEvent, index: number) {
    const step = event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" ? 1 : 0;
    if (!step) return;
    event.preventDefault();
    move(index, index + step);
  }

  function dragClass(index: number) {
    if (!drag) return "";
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
      <div className="playlist__lists">
        {playlists.map((p) => (
          <Button key={p.id} variant="item" active={p.id === selected?.id} onClick={() => select(p.id)}>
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
                <button type="button" className="playlist__title" onClick={() => play(selected.files, index)}>
                  <span className="playlist__number">{index + 1}</span>
                  <span className="playlist__song-name">{songName(file)}</span>
                </button>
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
