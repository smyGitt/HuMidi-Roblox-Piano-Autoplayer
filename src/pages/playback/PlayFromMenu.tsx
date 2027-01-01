import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { CaretDownIcon } from "@phosphor-icons/react";

const ORIGINAL_MIDI = "Original MIDI";

export interface PlayFromChoice {
  path: string;
  name: string;
}

interface PlayFromMenuProps {
  choices: readonly PlayFromChoice[];
  value: string | null;
  onChange: (path: string | null) => void;
}

export function PlayFromMenu({ choices, value, onChange }: PlayFromMenuProps) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const chosen = choices.find((choice) => choice.path === value) ?? null;
  const options = [{ path: null, name: ORIGINAL_MIDI }, ...choices];

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  function pick(path: string | null) {
    onChange(path);
    setOpen(false);
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") {
      setOpen(false);
      return;
    }
    const step = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
    if (step === 0) return;
    event.preventDefault();
    const buttons = [...event.currentTarget.querySelectorAll<HTMLElement>("[role='option']")];
    const focused = buttons.indexOf(document.activeElement as HTMLElement);
    const current = focused >= 0 ? focused : options.findIndex((option) => option.path === (chosen?.path ?? null));
    buttons[Math.min(buttons.length - 1, Math.max(0, current + step))]?.focus();
  }

  return (
    <div className="play-from-menu" ref={root}>
      <span className="play-from-menu__label">Play from</span>
      <button
        type="button"
        className="play-from-menu__pill"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Play from ${chosen?.name ?? ORIGINAL_MIDI}`}
        onClick={() => setOpen((current) => !current)}
      >
        <span className="play-from-menu__value">{chosen?.name ?? ORIGINAL_MIDI}</span>
        <CaretDownIcon weight="fill" className="play-from-menu__caret" />
      </button>
      {open && (
        <div className="play-from-menu__list" role="listbox" aria-label="Play from" onKeyDown={onKeyDown}>
          {options.map((option) => {
            const selected = (chosen?.path ?? null) === option.path;
            return (
              <button
                key={option.path ?? ORIGINAL_MIDI}
                type="button"
                role="option"
                aria-selected={selected}
                className={`play-from-menu__option${selected ? " play-from-menu__option--selected" : ""}`}
                onClick={() => pick(option.path)}
              >
                {option.name}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
