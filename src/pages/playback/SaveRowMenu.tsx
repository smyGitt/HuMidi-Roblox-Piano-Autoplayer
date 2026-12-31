import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { DotsThreeVerticalIcon, PencilSimpleIcon, PlayIcon, SlidersHorizontalIcon, TrashIcon } from "@phosphor-icons/react";
import { Button } from "../../components/Button";
import { useHoverClose } from "../../lib/useHoverClose";

interface SaveRowMenuProps {
  onLoad: () => void;
  onLoadAndEdit: () => void;
  onRename: () => void;
  onDelete: () => void;
}

/** The vertical-dots button at the end of a save row: one dropdown with the save's actions (the ones the old expand panel had). */
export function SaveRowMenu({ onLoad, onLoadAndEdit, onRename, onDelete }: SaveRowMenuProps) {
  const [open, setOpen] = useState(false);
  const [anchor, setAnchor] = useState<{ top: number; right: number } | null>(null);
  const buttonRef = useRef<HTMLSpanElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useHoverClose(open, () => setOpen(false), (target) => target.closest(".save-row-menu, .save-row-menu__menu") !== null);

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
    <span className="save-row-menu" ref={buttonRef}>
      <Button
        variant="icon"
        subtle
        size="md"
        aria-label="Save actions"
        title="Save actions"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          setAnchor({ top: rect.bottom + 4, right: window.innerWidth - rect.right });
          setOpen((o) => !o);
        }}
      >
        <DotsThreeVerticalIcon weight="regular" />
      </Button>
      {open &&
        anchor &&
        createPortal(
          <div
            ref={panelRef}
            className="sidebar__menu sidebar__menu--floating save-row-menu__menu"
            role="menu"
            style={{ top: anchor.top, right: anchor.right, left: "auto" }}
          >
            <Button variant="bare" className="sidebar__menu-item" role="menuitem" onClick={() => run(onLoad)}>
              <PlayIcon />
              Load
            </Button>
            <Button variant="bare" className="sidebar__menu-item" role="menuitem" onClick={() => run(onLoadAndEdit)}>
              <SlidersHorizontalIcon />
              Load and Edit
            </Button>
            <Button variant="bare" className="sidebar__menu-item" role="menuitem" onClick={() => run(onRename)}>
              <PencilSimpleIcon />
              Rename
            </Button>
            <Button variant="bare" className="sidebar__menu-item" role="menuitem" onClick={() => run(onDelete)}>
              <TrashIcon />
              Delete
            </Button>
          </div>,
          document.body,
        )}
    </span>
  );
}
