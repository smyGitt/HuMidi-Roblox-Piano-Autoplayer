import { useState, type MouseEvent, type ReactNode } from "react";
import { PlaylistIcon, QueueIcon, SlidersHorizontalIcon, TrashIcon } from "@phosphor-icons/react";
import { Menu, pointAnchor, type Anchor, type MenuItem } from "./Menu";
import { PlaylistCover } from "./PlaylistCover";
import { SongSettingsDialog } from "../dialogs/SongSettingsDialog";
import { usePlaylist } from "../state/PlaylistContext";

interface Target {
  file: string;
  anchor: Anchor;
  /** The playlist the row belongs to, if it can be taken out of it. */
  listId?: string;
  extra: MenuItem[];
  owner?: Element;
}

/** The menu for one song, shared by the playlist rows, the queue and the search. */
export function useSongMenu() {
  const { playlists, addToQueue, addToPlaylist, removeFromPlaylist } = usePlaylist();
  const [target, setTarget] = useState<Target | null>(null);
  const [settingsFor, setSettingsFor] = useState<string | null>(null);

  /** From a right click, or from the ⋯ button. */
  function open(event: MouseEvent, file: string, listId?: string, extra: MenuItem[] = []) {
    event.preventDefault();
    const rightClick = event.type === "contextmenu";
    const owner = rightClick ? undefined : event.currentTarget;
    if (!rightClick && target?.owner === owner) return setTarget(null);
    const anchor = owner ? owner.getBoundingClientRect() : pointAnchor(event.clientX, event.clientY);
    setTarget({ file, anchor, listId, extra, owner });
  }

  function items({ file, listId, extra }: Target): MenuItem[] {
    const home = playlists.find((p) => p.id === listId);
    const others = playlists.filter((p) => p.id !== "upload-queue" && p.id !== listId);
    return [
      ...extra,
      { label: "Add to queue", icon: <QueueIcon weight="fill" />, onSelect: () => addToQueue(file) },
      {
        label: "Add to playlist",
        icon: <PlaylistIcon weight="fill" />,
        submenu: others.length
          ? others.map((p) => ({
              label: p.name,
              icon: <PlaylistCover cover={p.cover} favorite={p.id === "favorites"} className="cover--tiny" />,
              disabled: p.files.includes(file),
              onSelect: () => void addToPlaylist(file, p.id),
            }))
          : [{ label: "No other playlists", disabled: true }],
      },
      { label: "Song settings", icon: <SlidersHorizontalIcon weight="fill" />, onSelect: () => setSettingsFor(file) },
      ...(home
        ? [
            {
              label: "Remove from playlist",
              icon: <TrashIcon weight="fill" />,
              disabled: !!home.folder,
              title: home.folder ? "This playlist mirrors its folder. Delete or move the file there." : undefined,
              onSelect: () => removeFromPlaylist(file, home.id),
            },
          ]
        : []),
    ];
  }

  const element: ReactNode = (
    <>
      {target && (
        <Menu anchor={target.anchor} items={items(target)} onClose={() => setTarget(null)} owner={() => target.owner ?? null} />
      )}
      {settingsFor && <SongSettingsDialog path={settingsFor} onClose={() => setSettingsFor(null)} />}
    </>
  );
  return { open, element, openFile: target?.file };
}
