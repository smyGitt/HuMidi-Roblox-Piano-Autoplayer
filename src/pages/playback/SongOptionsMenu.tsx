import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { DotsThreeIcon, FolderOpenIcon, ImageIcon, ListPlusIcon, PencilSimpleIcon, TrashIcon } from "@phosphor-icons/react";
import { Button } from "../../components/Button";
import { useHoverClose } from "../../lib/useHoverClose";

interface SongOptionsMenuProps {
  onEditThumbnail: () => void;
  onEditTitle: () => void;
  onRemoveThumbnail?: () => void;
  onChangeMidi?: () => void;
  onAddToPlaylist?: () => void;
}

export function SongOptionsMenu({ onEditThumbnail, onEditTitle, onRemoveThumbnail, onChangeMidi, onAddToPlaylist }: SongOptionsMenuProps) {
  const [open, setOpen] = useState(false);
  const [anchor, setAnchor] = useState<{ top: number; left: number } | null>(null);
  const buttonRef = useRef<HTMLSpanElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useHoverClose(open, () => setOpen(false), (target) => target.closest(".song-options, .song-options__menu") !== null);

  useEffect(() => {
    if (!open) return;
    function close(e: MouseEvent) {
      const target = e.target as Node;
      if (!buttonRef.current?.contains(target) && !panelRef.current?.contains(target)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  function run(action: () => void) {
    setOpen(false);
    action();
  }

  return (
    <span className="song-options" ref={buttonRef}>
      <Button
        variant="icon"
        subtle
        size="md"
        aria-label="Song options"
        title="Song options"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          setAnchor({ top: rect.bottom + 4, left: rect.left });
          setOpen((o) => !o);
        }}
      >
        <DotsThreeIcon weight="regular" />
      </Button>
      {open &&
        anchor &&
        createPortal(
          <div
            ref={panelRef}
            className="sidebar__menu sidebar__menu--floating song-options__menu"
            role="menu"
            style={{ top: anchor.top, left: anchor.left }}
          >
            {onAddToPlaylist && (
              <Button variant="bare" className="sidebar__menu-item" role="menuitem" onClick={() => run(onAddToPlaylist)}>
                <ListPlusIcon />
                Add to playlist
              </Button>
            )}
            <Button variant="bare" className="sidebar__menu-item" role="menuitem" onClick={() => run(onEditThumbnail)}>
              <ImageIcon />
              Edit thumbnail
            </Button>
            {onRemoveThumbnail && (
              <Button variant="bare" className="sidebar__menu-item" role="menuitem" onClick={() => run(onRemoveThumbnail)}>
                <TrashIcon />
                Remove thumbnail
              </Button>
            )}
            <Button variant="bare" className="sidebar__menu-item" role="menuitem" onClick={() => run(onEditTitle)}>
              <PencilSimpleIcon />
              Edit title
            </Button>
            {onChangeMidi && (
              <Button variant="bare" className="sidebar__menu-item" role="menuitem" onClick={() => run(onChangeMidi)}>
                <FolderOpenIcon />
                Change MIDI location
              </Button>
            )}
          </div>,
          document.body,
        )}
    </span>
  );
}
