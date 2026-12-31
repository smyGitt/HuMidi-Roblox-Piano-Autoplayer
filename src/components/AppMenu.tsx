import { useEffect, useRef, useState } from "react";
import {
  BugIcon,
  CertificateIcon,
  DiscordLogoIcon,
  GearSixIcon,
  HouseIcon,
  MusicNoteIcon,
  WaveformIcon,
  type Icon as PhosphorIcon,
} from "@phosphor-icons/react";
import type { PageId } from "../pages/pageIds";
import { Button } from "./Button";
import { DiscordRedirectDialog } from "../dialogs/DiscordRedirectDialog";
import { useHoverClose } from "../lib/useHoverClose";

const NAV_ITEMS: { id: PageId; label: string; icon: PhosphorIcon }[] = [
  { id: "playback", label: "Playback", icon: MusicNoteIcon },
  { id: "visualizer", label: "Visualizer", icon: WaveformIcon },
  { id: "settings", label: "Settings", icon: GearSixIcon },
  { id: "debug", label: "Debug", icon: BugIcon },
  { id: "license", label: "About", icon: CertificateIcon },
];

interface AppMenuProps {
  activePage: PageId;
  onNavigate: (page: PageId) => void;
  onHome: () => void;
  visualizerDisabled?: boolean;
}

export function AppMenu({ activePage, onNavigate, onHome, visualizerDisabled }: AppMenuProps) {
  const [open, setOpen] = useState(false);
  const [discordOpen, setDiscordOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useHoverClose(open, () => setOpen(false), (target) => ref.current?.contains(target) ?? false);

  useEffect(() => {
    if (!open) return;
    function close(e: MouseEvent) {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    window.addEventListener("mousedown", close);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", close);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="app-topbar__left">
    <Button variant="icon" subtle glow size="md" aria-label="Home" title="Home" onClick={onHome}>
      <HouseIcon weight="fill" />
    </Button>
    <div className="app-menu" ref={ref}>
      <Button
        variant="icon"
        subtle
        glow
        size="md"
        aria-label="Menu"
        title="Menu"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <GearSixIcon weight="fill" />
      </Button>
      {open && (
        <div className="sidebar__menu app-menu__menu" role="menu">
          {NAV_ITEMS.map(({ id, label, icon: NavIcon }) => (
            <Button
              key={id}
              variant="bare"
              className={`sidebar__menu-item app-menu__item${activePage === id ? " sidebar__menu-item--active" : ""}`}
              role="menuitem"
              disabled={id === "visualizer" && visualizerDisabled}
              onClick={() => {
                setOpen(false);
                onNavigate(id);
              }}
            >
              <NavIcon weight="fill" />
              {label}
            </Button>
          ))}
        </div>
      )}
    </div>
    <Button variant="icon" subtle glow size="md" aria-label="Discord" title="Discord" onClick={() => setDiscordOpen(true)}>
      <DiscordLogoIcon weight="fill" />
    </Button>
    {discordOpen && <DiscordRedirectDialog onClose={() => setDiscordOpen(false)} />}
    </div>
  );
}
