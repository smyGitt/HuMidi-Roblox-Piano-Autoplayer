import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  DotsThreeVerticalIcon,
  EjectIcon,
  ExportIcon,
  FloppyDiskIcon,
  FolderOpenIcon,
  ListBulletsIcon,
} from "@phosphor-icons/react";
import { Button } from "./Button";
import { LoadedParts } from "../pages/playback/LoadedParts";
import { usePlaybackEngine } from "../state/PlaybackEngineContext";
import { useOpenMidiFile } from "../lib/useOpenMidiFile";
import { useSaveFlow } from "../lib/useSaveFlow";
import { useHoverClose } from "../lib/useHoverClose";
import { useExportSheet } from "../lib/useExportSheet";

interface SongMenuProps {
  onEditTrackSelection: () => void;
}

/** The three-dots menu in the transport bar: open, save, show parts and close for the loaded song. */
export function SongMenu({ onEditTrackSelection }: SongMenuProps) {
  const engine = usePlaybackEngine();
  const openFile = useOpenMidiFile();
  const { openSaveDialog, dialogs } = useSaveFlow();
  const { canExport, exportSheet } = useExportSheet();
  const [menuOpen, setMenuOpen] = useState(false);
  const [partsOpen, setPartsOpen] = useState(false);
  const [anchor, setAnchor] = useState<{ left: number; bottom: number } | null>(null);
  const buttonRef = useRef<HTMLDivElement>(null);
  const floatRef = useRef<HTMLDivElement>(null);
  const loaded = engine.fileName !== "";
  const open = menuOpen || partsOpen;

  function toggle() {
    if (open) {
      setMenuOpen(false);
      setPartsOpen(false);
      return;
    }
    const rect = buttonRef.current?.getBoundingClientRect();
    if (rect) setAnchor({ left: rect.left, bottom: window.innerHeight - rect.top + 4 });
    setMenuOpen(true);
  }

  function close() {
    setMenuOpen(false);
    setPartsOpen(false);
  }

  // Only the small menu closes on hover-off; the parts panel stays until dismissed.
  useHoverClose(
    menuOpen,
    () => setMenuOpen(false),
    (target) => (buttonRef.current?.contains(target) ?? false) || (floatRef.current?.contains(target) ?? false),
  );

  useEffect(() => {
    if (!open) return;
    function outside(e: MouseEvent) {
      const target = e.target as Node;
      if (!buttonRef.current?.contains(target) && !floatRef.current?.contains(target)) close();
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") close();
    }
    window.addEventListener("mousedown", outside);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", outside);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  // The song was closed while the parts panel was showing.
  useEffect(() => {
    if (!loaded) setPartsOpen(false);
  }, [loaded]);

  const floating =
    anchor &&
    (menuOpen || partsOpen) &&
    createPortal(
      <div ref={floatRef}>
        {menuOpen && (
          <div className="song-menu__menu" role="menu" style={{ left: anchor.left, bottom: anchor.bottom }}>
            <Button
              variant="bare"
              className="sidebar__menu-item"
              role="menuitem"
              onClick={() => {
                close();
                openFile();
              }}
            >
              <FolderOpenIcon />
              Open file
            </Button>
            <Button
              variant="bare"
              className="sidebar__menu-item"
              role="menuitem"
              disabled={!engine.hasCompiledNotes}
              onClick={() => {
                close();
                openSaveDialog();
              }}
            >
              <FloppyDiskIcon />
              Save playback
            </Button>
            <Button
              variant="bare"
              className="sidebar__menu-item"
              role="menuitem"
              disabled={!canExport}
              onClick={() => {
                close();
                void exportSheet();
              }}
            >
              <ExportIcon />
              Export
            </Button>
            {loaded && (
              <Button
                variant="bare"
                className="sidebar__menu-item"
                role="menuitem"
                onClick={() => {
                  // Opens the Select Tracks modal directly. The old loaded-parts panel (partsOpen) is kept as
                  // unused legacy code below and is no longer reachable from this item.
                  close();
                  onEditTrackSelection();
                }}
              >
                <ListBulletsIcon />
                Toggle parts
              </Button>
            )}
            {loaded && (
              <Button
                variant="bare"
                className="sidebar__menu-item"
                role="menuitem"
                onClick={() => {
                  close();
                  void engine.clearSong();
                }}
              >
                <EjectIcon />
                Unload song
              </Button>
            )}
          </div>
        )}
        {partsOpen && (
          <div className="song-menu__parts" role="region" aria-label="Loaded parts" style={{ bottom: anchor.bottom }}>
            <LoadedParts
              parts={engine.parts}
              pedalCount={engine.pedalIntervals.length}
              editEnabled={engine.tracks.length > 0}
              onEditSelection={() => {
                close();
                onEditTrackSelection();
              }}
            />
          </div>
        )}
      </div>,
      document.body,
    );

  return (
    <div className="song-menu" ref={buttonRef}>
      <Button
        variant="icon"
        subtle
        glow
        size="md"
        aria-label="Song menu"
        title="Song menu"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={toggle}
      >
        <DotsThreeVerticalIcon weight="regular" />
      </Button>
      {floating}
      {/* portalled so the dialogs stack above the sidebar and top bar, not inside the transport bar */}
      {createPortal(dialogs, document.body)}
    </div>
  );
}
