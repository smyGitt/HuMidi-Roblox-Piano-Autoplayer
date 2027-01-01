import { useState, type ReactNode } from "react";
import { CaretLeftIcon, FootprintsIcon, SlidersHorizontalIcon, SparkleIcon, XIcon } from "@phosphor-icons/react";
import { Button } from "./Button";
import type { DrawerId, DrawerStack } from "../lib/drawerStack";

interface DrawerProps {
  id: DrawerId;
  label: string;
  depth: number;
  onClose: () => void;
  onRaise: () => void;
  actions?: ReactNode;
  head?: ReactNode;
  icon?: ReactNode;
  onBack?: () => void;
  heading?: boolean;
  children: ReactNode;
}

export function Drawer({ id, label, depth, onClose, onRaise, actions, head, icon, onBack, heading, children }: DrawerProps) {
  const open = depth >= 0;
  const [mounted, setMounted] = useState(open);
  if (open && !mounted) setMounted(true);
  return (
    <section
      className="drawer"
      data-drawer={id}
      data-state={open ? "open" : "closed"}
      data-depth={open ? depth : undefined}
      aria-label={label}
      aria-hidden={!open}
      inert={!open}
      onPointerDownCapture={() => {
        if (depth > 0) onRaise();
      }}
      onTransitionEnd={(e) => {
        if (e.target === e.currentTarget && !open) setMounted(false);
      }}
    >
      <div className="drawer__bar drawer__bar--divided">
        <span className="drawer__heading">
          {onBack && (
            <Button variant="icon" subtle glow size="md" aria-label="Back" title="Back" className="drawer__back" onClick={onBack}>
              <CaretLeftIcon />
            </Button>
          )}
          {icon && <span className="drawer__icon" aria-hidden="true">{icon}</span>}
          <span className={`drawer__title${heading ? " drawer__title--heading" : ""}`}>{label}</span>
        </span>
        {actions && <div className="drawer__actions">{actions}</div>}
        {!actions && (
          <Button variant="icon" subtle glow size="md" aria-label={`Close ${label}`} title={`Close ${label}`} onClick={onClose}>
            <XIcon weight="regular" />
          </Button>
        )}
      </div>
      {head && <div className="drawer__head">{head}</div>}
      <div className="drawer__body">{mounted && children}</div>
    </section>
  );
}

const TOGGLES: { id: DrawerId; label: string; icon: typeof SlidersHorizontalIcon }[] = [
  { id: "playback", label: "Playback options", icon: SlidersHorizontalIcon },
  { id: "pedal", label: "Pedal options", icon: FootprintsIcon },
  { id: "humanize", label: "Humanize options", icon: SparkleIcon },
];

interface DrawerTogglesProps {
  open: DrawerStack;
  disabled?: boolean;
  onToggle: (id: DrawerId) => void;
}

export function DrawerToggles({ open, disabled, onToggle }: DrawerTogglesProps) {
  return (
    <>
      {TOGGLES.map(({ id, label, icon: ToggleIcon }) => (
        <Button
          key={id}
          variant="icon"
          subtle
          glow
          size="md"
          active={open.includes(id)}
          aria-pressed={open.includes(id)}
          aria-label={label}
          title={label}
          className="drawer-toggle"
          disabled={disabled}
          onClick={() => onToggle(id)}
        >
          <ToggleIcon weight="fill" />
        </Button>
      ))}
    </>
  );
}
