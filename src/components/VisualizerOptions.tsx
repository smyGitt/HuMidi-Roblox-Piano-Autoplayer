import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowDownIcon,
  ArrowLineLeftIcon,
  DotsThreeOutlineVerticalIcon,
  FootprintsIcon,
  ListIcon,
  PianoKeysIcon,
} from "@phosphor-icons/react";
import { Button } from "./Button";
import { useAppSettings } from "../state/AppSettingsContext";
import { useVisualizerExtend } from "../state/VisualizerPanelContext";

interface OptionToggleProps {
  label: string;
  on: boolean;
  onToggle: () => void;
  children: ReactNode;
}

function OptionToggle({ label, on, onToggle, children }: OptionToggleProps) {
  return (
    <Button
      variant="icon"
      subtle
      glow
      size="md"
      className={`visualizer-options__toggle${on ? " visualizer-options__toggle--on" : ""}`}
      aria-label={label}
      title={label}
      aria-pressed={on}
      onClick={onToggle}
    >
      {children}
    </Button>
  );
}

export function VisualizerOptions() {
  const settings = useAppSettings();
  const extend = useVisualizerExtend();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      rootRef.current?.querySelector<HTMLButtonElement>(".visualizer-options__button")?.focus();
    };
    document.addEventListener("mousedown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("mousedown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  return (
    <div ref={rootRef} className={`visualizer-options${open ? " visualizer-options--open" : ""}`}>
      <Button
        variant="icon"
        subtle
        glow
        size="md"
        className="visualizer-options__button"
        aria-label="Visualizer options"
        title="Visualizer options"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <DotsThreeOutlineVerticalIcon weight="fill" />
      </Button>
      {open && (
        <div role="group" aria-label="Visualizer settings" className="visualizer-options__menu">
          <OptionToggle
            label="Show timeline"
            on={settings.showTimeline}
            onToggle={() => settings.setShowTimeline(!settings.showTimeline)}
          >
            <ListIcon />
          </OptionToggle>
          <OptionToggle
            label="Horizontal scrolling"
            on={settings.visualizerHorizontal}
            onToggle={() => settings.setVisualizerHorizontal(!settings.visualizerHorizontal)}
          >
            <ArrowDownIcon
              className={`visualizer-options__arrow${settings.visualizerHorizontal ? " visualizer-options__arrow--sideways" : ""}`}
            />
          </OptionToggle>
          <OptionToggle
            label="Show piano"
            on={settings.showPiano}
            onToggle={() => settings.setShowPiano(!settings.showPiano)}
          >
            <PianoKeysIcon weight="fill" />
          </OptionToggle>
          <OptionToggle
            label="Show pedal"
            on={settings.showPianoPedal}
            onToggle={() => settings.setShowPianoPedal(!settings.showPianoPedal)}
          >
            <FootprintsIcon weight="fill" />
          </OptionToggle>
          <OptionToggle label="Auto extend" on={extend.mode === "auto"} onToggle={extend.toggleAuto}>
            <ArrowLineLeftIcon weight="fill" />
          </OptionToggle>
        </div>
      )}
    </div>
  );
}
