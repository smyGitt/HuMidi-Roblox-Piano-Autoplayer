import { useRef, useState, type PointerEvent } from "react";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { BooksIcon, FolderPlusIcon, PlaylistIcon } from "@phosphor-icons/react";
import { Menu, type Anchor } from "./Menu";
import { PlaylistCover } from "./PlaylistCover";
import { isTauri, listMidiFiles } from "../lib/tauri";
import { pointerDrag } from "../lib/pointerDrag";
import { FAVORITES_ID, type Playlist } from "../lib/playlist";
import { useLog } from "../state/LogContext";
import { usePlaylist } from "../state/PlaylistContext";

function describe(playlist: Playlist): string {
  const count = `${playlist.files.length} ${playlist.files.length === 1 ? "song" : "songs"}`;
  return `${playlist.folder ? "Folder" : "Playlist"} · ${count}`;
}

interface LibraryPanelProps {
  width: number;
  /** Shows only the covers. */
  collapsed: boolean;
  onToggleCollapsed: () => void;
  onOpen: () => void;
}

export function LibraryPanel({ width, collapsed, onToggleCollapsed, onOpen }: LibraryPanelProps) {
  const { playlists, setPlaylists, selectedId, select, dropOver, movePlaylist } = usePlaylist();
  const [moving, setMoving] = useState<{ id: string; over: string } | null>(null);
  const { appendLog } = useLog();
  const selected = playlists.find((p) => p.id === selectedId) ?? playlists[0];
  const [createAt, setCreateAt] = useState<Anchor | null>(null);
  const createButton = useRef<HTMLButtonElement>(null);

  function show(id: string) {
    select(id);
    onOpen();
  }

  function add(playlist: Omit<Playlist, "id">) {
    const id = crypto.randomUUID();
    setPlaylists((all) => [...all, { id, ...playlist }]);
    show(id);
  }

  const movable = (id: string) => id !== FAVORITES_ID && id !== "upload-queue";

  function startDrag(event: PointerEvent, id: string) {
    if (!movable(id)) return;
    let over = id;
    pointerDrag(event, {
      onMove: (e) => {
        const row = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>("[data-playlist-id]");
        const target = row?.dataset.playlistId;
        if (target && movable(target)) over = target;
        setMoving({ id, over });
      },
      onEnd: (_, dropped) => {
        setMoving(null);
        if (dropped && over !== id) movePlaylist(id, over);
      },
    });
  }

  function moveClass(id: string) {
    if (!moving) return "";
    if (id === moving.id) return " media-row--dragged";
    if (id !== moving.over) return "";
    const from = playlists.findIndex((p) => p.id === moving.id);
    return playlists.findIndex((p) => p.id === id) < from ? " media-row--above" : " media-row--below";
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

  const own = playlists.filter((p) => p.id !== FAVORITES_ID && p.id !== "upload-queue").length;

  return (
    <aside
      className={`side-column side-column--left${collapsed ? " side-column--rail" : ""}`}
      style={collapsed ? undefined : { width }}
      aria-label="Library"
    >
      <div className="side-column__header">
        <button
          type="button"
          className="library__toggle"
          aria-label={collapsed ? "Expand library" : "Collapse library"}
          title={collapsed ? "Expand library" : "Collapse library"}
          onClick={onToggleCollapsed}
        >
          <BooksIcon weight="fill" />
          {!collapsed && <span>Your Library</span>}
        </button>
        <button
          ref={createButton}
          type="button"
          className="library__create"
          aria-label="Create"
          title="Create a playlist"
          onClick={(e) => setCreateAt(createAt ? null : e.currentTarget.getBoundingClientRect())}
        >
          {collapsed ? "+" : "+ Create"}
        </button>
        {createAt && (
          <Menu
            anchor={createAt}
            owner={() => createButton.current}
            onClose={() => setCreateAt(null)}
            items={[
              {
                label: "New playlist",
                icon: <PlaylistIcon weight="fill" />,
                onSelect: () => add({ name: `Playlist ${own + 1}`, files: [] }),
              },
              { label: "Open folder", icon: <FolderPlusIcon weight="fill" />, onSelect: () => void addFolder() },
            ]}
          />
        )}
      </div>
      <div className="side-column__list">
        {playlists.map((p) => (
          <button
            key={p.id}
            type="button"
            data-playlist-id={p.id}
            title={p.name}
            className={`media-row${p.id === selected?.id ? " media-row--active" : ""}${dropOver === p.id ? " media-row--drop" : ""}${moveClass(p.id)}`}
            onPointerDown={(e) => startDrag(e, p.id)}
            onClick={() => show(p.id)}
          >
            <PlaylistCover cover={p.cover} favorite={p.id === FAVORITES_ID} />
            {!collapsed && (
              <span className="media-row__text">
                <span className="media-row__title">{p.name}</span>
                <span className="media-row__meta">{describe(p)}</span>
              </span>
            )}
          </button>
        ))}
      </div>
    </aside>
  );
}
