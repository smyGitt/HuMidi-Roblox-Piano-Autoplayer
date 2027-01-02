import { useRef, useState } from "react";
import {
  BugIcon,
  CertificateIcon,
  GearSixIcon,
  HouseIcon,
  ImageIcon,
  MusicNoteIcon,
  QueueIcon,
  SidebarSimpleIcon,
  TranslateIcon,
  PianoKeysIcon,
  WaveformIcon,
  type Icon as PhosphorIcon,
} from "@phosphor-icons/react";
import logo from "../assets/humidi_logo.ico";
import type { PageId } from "../pages/pageIds";
import { Button } from "./Button";
import { Menu, type Anchor } from "./Menu";
import { SearchBox } from "./SearchBox";

const MENU: { id: PageId; label: string; icon: PhosphorIcon }[] = [
  { id: "playback", label: "Playback", icon: MusicNoteIcon },
  { id: "visualizer", label: "Visualizer", icon: WaveformIcon },
  { id: "live", label: "Live MIDI", icon: PianoKeysIcon },
  { id: "translator", label: "Translator", icon: TranslateIcon },
  { id: "settings", label: "Settings", icon: GearSixIcon },
  { id: "debug", label: "Debug", icon: BugIcon },
  { id: "license", label: "About", icon: CertificateIcon },
];

interface TopBarProps {
  activePage: PageId;
  onNavigate: (page: PageId) => void;
  visualizerDisabled?: boolean;
  libraryOpen: boolean;
  onToggleLibrary: () => void;
  queueOpen: boolean;
  onToggleQueue: () => void;
  backdrop: boolean;
  onToggleBackdrop: () => void;
}

export function TopBar({
  activePage,
  onNavigate,
  visualizerDisabled,
  libraryOpen,
  onToggleLibrary,
  queueOpen,
  onToggleQueue,
  backdrop,
  onToggleBackdrop,
}: TopBarProps) {
  const [menuAt, setMenuAt] = useState<Anchor | null>(null);
  const menuButton = useRef<HTMLDivElement>(null);

  return (
    <header className="top-bar">
      <div className="top-bar__start">
        <div className="app-menu" ref={menuButton}>
          <Button
            variant="icon"
            subtle
            aria-label="Menu"
            aria-expanded={menuAt !== null}
            title="Menu"
            onClick={(e) => setMenuAt(menuAt ? null : e.currentTarget.getBoundingClientRect())}
          >
            <img src={logo} alt="" width={22} height={22} />
          </Button>
          {menuAt && (
            <Menu
              anchor={menuAt}
              owner={() => menuButton.current}
              onClose={() => setMenuAt(null)}
              items={[
                ...MENU.map(({ id, label, icon: MenuIcon }) => ({
                  label,
                  icon: <MenuIcon weight="fill" />,
                  active: activePage === id,
                  disabled: id === "visualizer" && visualizerDisabled,
                  onSelect: () => onNavigate(id),
                })),
                {
                  label: `Moving background: ${backdrop ? "on" : "off"}`,
                  icon: <ImageIcon weight="fill" />,
                  onSelect: onToggleBackdrop,
                },
              ]}
            />
          )}
        </div>
        <Button variant="icon" subtle active={libraryOpen} aria-label="Toggle library" title="Show or hide the library" onClick={onToggleLibrary}>
          <SidebarSimpleIcon weight="fill" />
        </Button>
      </div>
      <div className="top-bar__center">
        <Button variant="icon" subtle active={activePage === "playlist"} aria-label="Home" title="Home" onClick={() => onNavigate("playlist")}>
          <HouseIcon weight="fill" />
        </Button>
        <SearchBox />
      </div>
      <div className="top-bar__end">
        <Button variant="icon" subtle active={queueOpen} aria-label="Toggle queue" title="Show or hide the queue" onClick={onToggleQueue}>
          <QueueIcon weight="fill" />
        </Button>
      </div>
    </header>
  );
}
