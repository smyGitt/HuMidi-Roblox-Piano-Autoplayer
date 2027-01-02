import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  PlusIcon,
  MusicNoteIcon,
  CaretDoubleLeftIcon,
  CaretDoubleRightIcon,
  ListIcon,
  FolderOpenIcon,
  TextboxIcon,
  MagnifyingGlassIcon,
  PlaylistIcon,
} from "@phosphor-icons/react";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { Button } from "./Button";
import { Label } from "./Label";
import { usePlaybackEngine } from "../state/PlaybackEngineContext";
import {
  getSaveDir,
  getSongThumbnails,
  isTauri,
  listSaves,
  listSongFolders,
  createSongFolder,
  setSongMidi,
  type SongFolder,
  type SongSource,
} from "../lib/tauri";
import { fileNameFromPath } from "../lib/fileNameFromPath";
import { matchesQuery, matchesTag, showsPlaylists } from "../lib/songFilter";
import { usePlaylists } from "../state/PlaylistsContext";
import { playlistCover, type Playlist } from "../pages/playlist/playlists";
import { MIDI_EXTENSIONS } from "../lib/midiExtensions";
import { useLog } from "../state/LogContext";
import { useHoverClose } from "../lib/useHoverClose";

interface SidebarSong {
  songId: string;
  name: string;
  midiPath: string | null;
  source: SongSource;
  saveCount: number;
}

function SongItem({
  song,
  thumbnail,
  selected,
  onOpen,
}: {
  song: SidebarSong;
  thumbnail: string | null;
  selected: boolean;
  onOpen: () => void;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const shown = thumbnail && thumbnail !== failedSrc ? thumbnail : null;
  return (
    <Button
      variant="bare"
      className={`sidebar__song${selected ? " sidebar__song--selected" : ""}`}
      aria-current={selected}
      onClick={onOpen}
      title={song.name}
      aria-label={song.name}
    >
      <span className="sidebar__song-image">
        {shown ? (
          <img src={shown} alt="" onError={() => setFailedSrc(shown)} />
        ) : (
          <span className="sidebar__song-placeholder">
            <MusicNoteIcon weight="fill" />
          </span>
        )}
      </span>
      <Label className="sidebar__song-name">{song.name}</Label>
    </Button>
  );
}

function PlaylistItem({
  playlist,
  cover,
  selected,
  onOpen,
}: {
  playlist: Playlist;
  cover: string | null;
  selected: boolean;
  onOpen: () => void;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const shown = cover && cover !== failedSrc ? cover : null;
  return (
    <Button
      variant="bare"
      className={`sidebar__song sidebar__playlist${selected ? " sidebar__song--selected" : ""}`}
      aria-current={selected}
      onClick={onOpen}
      title={playlist.name}
      aria-label={`Playlist ${playlist.name}`}
    >
      <span className="sidebar__song-image">
        {shown ? (
          <img src={shown} alt="" onError={() => setFailedSrc(shown)} />
        ) : (
          <span className="sidebar__song-placeholder">
            <PlaylistIcon />
          </span>
        )}
      </span>
      <Label className="sidebar__song-name">{playlist.name}</Label>
    </Button>
  );
}

const TAGS = ["MIDI", "Text Sheet", "Playlist"] as const;
type Tag = (typeof TAGS)[number];

interface SidebarProps {
  inert?: boolean;
  collapsed: boolean;
  onToggle: () => void;
  onFromText: () => void;
  selectedSongId: string | null;
  onSelectSong: (songId: string) => void;
  selectedPlaylistId?: string | null;
  onSelectPlaylist?: (playlistId: string, created?: boolean) => void;
}

export function Sidebar({
  inert,
  collapsed,
  onToggle,
  onFromText,
  selectedSongId,
  onSelectSong,
  selectedPlaylistId = null,
  onSelectPlaylist,
}: SidebarProps) {
  const engine = usePlaybackEngine();
  const playlistsApi = usePlaylists();
  const { appendLog } = useLog();
  const [menuOpen, setMenuOpen] = useState(false);
  // Hover is worked out from the pointer position and the sidebar's rectangle instead of from
  // :hover or mouseenter/leave. When the sidebar changes size under a still pointer the browser
  // can take seconds to update those, so the title/icon slide would start late.
  const [pointerInside, setHovered] = useState(false);
  const hovered = pointerInside && !inert;
  const asideRef = useRef<HTMLElement>(null);
  const pointer = useRef<{ x: number; y: number } | null>(null);

  const syncHover = useCallback(() => {
    const rect = asideRef.current?.getBoundingClientRect();
    const p = pointer.current;
    const inside = !!rect && !!p && p.x >= rect.left && p.x <= rect.right && p.y >= rect.top && p.y <= rect.bottom;
    setHovered(inside);
  }, []);

  useEffect(() => {
    function onMove(e: PointerEvent) {
      pointer.current = { x: e.clientX, y: e.clientY };
      syncHover();
    }
    function onLeave(e: MouseEvent) {
      // Only a real exit from the window counts. Swapping the nodes under a still pointer (the toggle
      // icons, the title) can raise a stray mouseleave on <html>, which used to wipe the position.
      const outside = e.clientX <= 0 || e.clientY <= 0 || e.clientX >= window.innerWidth || e.clientY >= window.innerHeight;
      if (!outside) return;
      pointer.current = null;
      syncHover();
    }
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerdown", onMove);
    document.documentElement.addEventListener("mouseleave", onLeave);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onMove);
      document.documentElement.removeEventListener("mouseleave", onLeave);
    };
  }, [syncHover]);

  // The sidebar's rectangle changes when it collapses or expands, with no pointer event to follow it.
  // Re-check right away, then every frame for a second, so the last known pointer position is compared
  // with the new rectangle as soon as layout has settled.
  useLayoutEffect(() => {
    syncHover();
    let frame = 0;
    const until = performance.now() + 1000;
    const tick = () => {
      syncHover();
      if (performance.now() < until) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [collapsed, syncHover]);
  const [scrolled, setScrolled] = useState(false);
  // The song list scrolls natively with its own bar hidden; this thumb is drawn over the rows (it takes no
  // layout space and paints no track), so nothing sits behind the row highlight.
  const songsRef = useRef<HTMLDivElement>(null);
  const thumbDrag = useRef<{ y: number; scrollTop: number } | null>(null);
  const [thumb, setThumb] = useState<{ top: number; height: number } | null>(null);
  const syncThumb = useCallback(() => {
    const el = songsRef.current;
    if (!el) return;
    if (el.scrollHeight <= el.clientHeight + 1) {
      setThumb(null);
      return;
    }
    const height = Math.max(24, (el.clientHeight * el.clientHeight) / el.scrollHeight);
    const top = (el.scrollTop / (el.scrollHeight - el.clientHeight)) * (el.clientHeight - height);
    setThumb({ top, height });
  }, []);
  const [tag, setTag] = useState<Tag | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  // The + menu is drawn on the page (portalled), so the sidebar's clipping, even as a narrow rail, can't cut it.
  const menuPanelRef = useRef<HTMLDivElement>(null);
  const [menuAnchor, setMenuAnchor] = useState<{ top: number; left: number } | null>(null);
  // The tag pills scroll sideways (wheel, drag, touch) with no visible bar; a fade shows when more are hidden.
  const tagsRef = useRef<HTMLDivElement>(null);
  const tagsDrag = useRef<{ x: number; left: number; moved: boolean } | null>(null);
  const [tagsFade, setTagsFade] = useState(false);
  const syncTagsFade = useCallback(() => {
    const el = tagsRef.current;
    if (el) setTagsFade(el.scrollLeft + el.clientWidth < el.scrollWidth - 1);
  }, []);
  useEffect(() => {
    syncTagsFade();
    const el = tagsRef.current;
    if (!el) return;
    const observer = new ResizeObserver(syncTagsFade);
    observer.observe(el);
    return () => observer.disconnect();
  }, [collapsed, syncTagsFade]);
  // The + button and its menu are one hover region (not the rest of the header).
  useHoverClose(menuOpen, () => setMenuOpen(false), (target) => target.closest(".sidebar__add, .sidebar__menu") !== null);

  useEffect(() => {
    if (!menuOpen) return;
    function close(e: MouseEvent) {
      const target = e.target as Node;
      if (!menuRef.current?.contains(target) && !menuPanelRef.current?.contains(target)) setMenuOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setMenuOpen(false);
    }
    window.addEventListener("mousedown", close);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", close);
      window.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);
  const [songs, setSongs] = useState<SidebarSong[]>([]);
  const [thumbnails, setThumbnails] = useState<Record<string, string>>({});

  const refresh = useCallback(async () => {
    if (!isTauri()) return;
    try {
      const dir = await getSaveDir();
      const saves = dir ? await listSaves(dir) : [];
      const folders = await listSongFolders().catch(() => [] as SongFolder[]);
      const byId = new Map<string, SidebarSong>();
      for (const f of folders) {
        byId.set(f.song_id, { songId: f.song_id, name: f.name, midiPath: f.midi_path ?? null, source: f.source ?? "midi", saveCount: 0 });
      }
      for (const s of saves) {
        const id = s.song_id || s.song_name;
        const song = byId.get(id) ?? { songId: id, name: s.song_name, midiPath: null, source: "midi" as const, saveCount: 0 };
        song.saveCount += 1;
        byId.set(id, song);
      }
      const list = [...byId.values()];
      setSongs(list);
      if (list.length === 0) {
        setThumbnails({});
        return;
      }
      setThumbnails(await getSongThumbnails(list.map((s) => s.songId)).catch(() => ({})));
    } catch {
      setSongs([]);
      setThumbnails({});
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh, engine.saveCount]);

  async function addFromMidi() {
    setMenuOpen(false);
    const picked = await openDialog({ multiple: true, filters: [{ name: "MIDI", extensions: MIDI_EXTENSIONS }] });
    if (!picked) return;
    const paths = typeof picked === "string" ? [picked] : picked;
    for (const path of paths) {
      try {
        const created = await createSongFolder();
        await setSongMidi(created.song_id, path);
      } catch (e) {
        appendLog(`Failed to add ${fileNameFromPath(path)}: ${String(e)}`);
      }
    }
    await refresh();
  }

  // The search narrows what the pills already leave showing; it never looks outside that list.
  const [query, setQuery] = useState("");
  const sorted = useMemo(() => {
    return songs
      .filter((s) => matchesTag(s, tag) && matchesQuery(s.name, query))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [songs, tag, query]);
  const sortedPlaylists = useMemo(() => {
    if (!showsPlaylists(tag)) return [];
    return playlistsApi.playlists
      .filter((p) => matchesQuery(p.name, query))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [playlistsApi.playlists, tag, query]);

  useEffect(() => {
    syncThumb();
    const el = songsRef.current;
    if (!el) return;
    const observer = new ResizeObserver(syncThumb);
    observer.observe(el);
    Array.from(el.children).forEach((child) => observer.observe(child));
    return () => observer.disconnect();
  }, [collapsed, sorted, sortedPlaylists, syncThumb]);

  return (
    <aside
      ref={asideRef}
      inert={inert}
      className={`sidebar${collapsed ? " sidebar--collapsed" : ""}${hovered ? " sidebar--hovered" : ""}`}
    >
      <div className={`sidebar__head${scrolled ? " sidebar__head--scrolled" : ""}`}>
      <div className="sidebar__header" ref={menuRef}>
        <span className="sidebar__collapse-slot">
          <Button
            variant="icon"
            subtle
            glow
            size="md"
            className="sidebar__collapse"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            onClick={(e) => {
              // The pointer is on the toggle right now; use that for the layout change it triggers.
              if (e.detail > 0) pointer.current = { x: e.clientX, y: e.clientY };
              onToggle();
            }}
          >
            {!collapsed ? (
              <CaretDoubleLeftIcon weight="regular" />
            ) : (
              <span className="sidebar__toggle-swap" data-hovered={hovered}>
                <ListIcon weight="regular" className="sidebar__toggle-list" />
                <CaretDoubleRightIcon weight="regular" className="sidebar__toggle-caret" />
              </span>
            )}
          </Button>
        </span>
        <span className="sidebar__title">Library</span>
        <Button
          variant="icon"
          subtle
          glow
          size="md"
          className="sidebar__add"
          aria-label="Add song"
          title="Add song"
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            setMenuAnchor({ top: rect.bottom + 4, left: rect.left });
            setMenuOpen((o) => !o);
          }}
        >
          <PlusIcon weight="regular" />
        </Button>
        {menuOpen &&
          menuAnchor &&
          createPortal(
          <div
            ref={menuPanelRef}
            className="sidebar__menu sidebar__menu--floating"
            role="menu"
            style={{ top: menuAnchor.top, left: menuAnchor.left }}
          >
            <Button variant="bare" className="sidebar__menu-item" role="menuitem" onClick={() => void addFromMidi()}>
              <FolderOpenIcon weight="fill" />
              From MIDI
            </Button>
            <Button
              variant="bare"
              className="sidebar__menu-item"
              role="menuitem"
              onClick={() => {
                setMenuOpen(false);
                onFromText();
              }}
            >
              <TextboxIcon />
              From text
            </Button>
            <Button
              variant="bare"
              className="sidebar__menu-item"
              role="menuitem"
              onClick={() => {
                setMenuOpen(false);
                onSelectPlaylist?.(playlistsApi.create(), true);
              }}
            >
              <PlaylistIcon />
              New playlist
            </Button>
          </div>,
          document.body,
        )}
      </div>
      <div
        ref={tagsRef}
        className={`sidebar__tags${tagsFade ? " sidebar__tags--fade" : ""}`}
        role="group"
        aria-label="Filter songs"
        onWheel={(e) => {
          const el = e.currentTarget;
          el.scrollLeft += e.deltaY + e.deltaX;
        }}
        onScroll={syncTagsFade}
        onPointerDown={(e) => {
          if (e.pointerType === "touch") return; // touch scrolls natively
          tagsDrag.current = { x: e.clientX, left: e.currentTarget.scrollLeft, moved: false };
        }}
        onPointerMove={(e) => {
          const drag = tagsDrag.current;
          if (!drag) return;
          const dx = e.clientX - drag.x;
          if (Math.abs(dx) > 4) drag.moved = true;
          if (drag.moved) e.currentTarget.scrollLeft = drag.left - dx;
        }}
        onPointerUp={() => {
          // keep `moved` until the click that follows the drag has been swallowed
          window.setTimeout(() => {
            tagsDrag.current = null;
          }, 0);
        }}
        onPointerLeave={() => {
          tagsDrag.current = null;
        }}
        onClickCapture={(e) => {
          if (tagsDrag.current?.moved) {
            e.preventDefault();
            e.stopPropagation();
          }
        }}
      >
        {TAGS.map((t) => (
          <Button
            key={t}
            variant="bare"
            className={`sidebar__tag${tag === t ? " sidebar__tag--active" : ""}`}
            aria-pressed={tag === t}
            onClick={() => setTag(tag === t ? null : t)}
          >
            {t}
          </Button>
        ))}
      </div>
      {!collapsed && (
        <div className="sidebar__search">
          <MagnifyingGlassIcon className="sidebar__search-icon" weight="regular" aria-hidden="true" />
          <input
            type="text"
            className="field sidebar__search-input"
            aria-label="Search this list"
            placeholder="Search this list"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") setQuery("");
            }}
          />
        </div>
      )}
      </div>
      <div className="sidebar__songs-wrap">
      <div
        ref={songsRef}
        className="sidebar__songs"
        role="list"
        onScroll={(e) => {
          setScrolled(e.currentTarget.scrollTop > 0);
          syncThumb();
        }}
      >
        {sortedPlaylists.map((playlist) => (
          <PlaylistItem
            key={playlist.id}
            playlist={playlist}
            cover={playlistCover(playlist, thumbnails)}
            selected={playlist.id === selectedPlaylistId}
            onOpen={() => onSelectPlaylist?.(playlist.id)}
          />
        ))}
        {sorted.map((song) => (
          <SongItem
            key={song.songId}
            song={song}
            thumbnail={thumbnails[song.songId] ?? null}
            selected={song.songId === selectedSongId}
            onOpen={() => onSelectSong(song.songId)}
          />
        ))}
      </div>
      {thumb && (
        <div
          className="sidebar__thumb"
          aria-hidden="true"
          style={{ top: thumb.top, height: thumb.height }}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            thumbDrag.current = { y: e.clientY, scrollTop: songsRef.current?.scrollTop ?? 0 };
          }}
          onPointerMove={(e) => {
            const el = songsRef.current;
            const drag = thumbDrag.current;
            if (!el || !drag) return;
            const travel = el.clientHeight - thumb.height;
            if (travel <= 0) return;
            el.scrollTop = drag.scrollTop + ((e.clientY - drag.y) / travel) * (el.scrollHeight - el.clientHeight);
          }}
          onPointerUp={() => {
            thumbDrag.current = null;
          }}
          onPointerCancel={() => {
            thumbDrag.current = null;
          }}
        />
      )}
      </div>
    </aside>
  );
}
