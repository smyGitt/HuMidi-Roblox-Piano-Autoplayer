import { useEffect, useRef, useState, type CSSProperties, InputHTMLAttributes, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";

import { Menu, type Anchor } from "./Menu";

const PERCENT = 100;
const DEFAULT_RANGE_MAX = 100;

function join(base: string, className?: string) {
  return className ? `${base} ${className}` : base;
}

/**
 * A native select whose list is drawn like every other menu: the system's own
 * list cannot be styled. The select stays, so its value and `onChange` work as usual.
 */
export function Select({ className, onMouseDown, onKeyDown, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  const ref = useRef<HTMLSelectElement>(null);
  const [anchor, setAnchor] = useState<Anchor | null>(null);
  const close = () => {
    setAnchor(null);
    ref.current?.focus();
  };

  function open() {
    const select = ref.current;
    if (select && !select.disabled) setAnchor(select.getBoundingClientRect());
  }

  function choose(value: string) {
    const select = ref.current;
    if (!select || select.value === value) return;
    select.value = value;
    select.dispatchEvent(new Event("change", { bubbles: true }));
  }

  useEffect(() => {
    if (!anchor) return;
    const items = () => [...document.querySelectorAll<HTMLButtonElement>("[data-floating] .menu__item")];
    // The menu is placed after its first paint, and cannot take the focus before.
    const frame = requestAnimationFrame(() => (items().find((i) => i.classList.contains("menu__item--active")) ?? items()[0])?.focus());
    const onArrow = (event: KeyboardEvent) => {
      const step = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
      if (!step) return;
      event.preventDefault();
      const all = items();
      all[(all.indexOf(document.activeElement as HTMLButtonElement) + step + all.length) % all.length]?.focus();
    };
    // Scrolling the page would leave the list behind.
    const onScroll = (event: Event) => {
      if (!(event.target as Element).closest?.("[data-floating]")) setAnchor(null);
    };
    window.addEventListener("keydown", onArrow);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("keydown", onArrow);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [anchor]);

  return (
    <>
      <select
        ref={ref}
        className={join("field", className)}
        onMouseDown={(event) => {
          onMouseDown?.(event);
          if (event.button !== 0) return;
          event.preventDefault();
          event.currentTarget.focus();
          if (anchor) setAnchor(null);
          else open();
        }}
        onKeyDown={(event) => {
          onKeyDown?.(event);
          if (!["Enter", " ", "ArrowDown", "ArrowUp"].includes(event.key)) return;
          event.preventDefault();
          event.stopPropagation();
          open();
        }}
        {...rest}
      />
      {anchor && (
        <Menu
          anchor={anchor}
          owner={() => ref.current}
          onClose={close}
          items={[...(ref.current?.options ?? [])].map((option) => ({
            label: option.text,
            disabled: option.disabled,
            active: option.selected,
            onSelect: () => choose(option.value),
          }))}
        />
      )}
    </>
  );
}

export function TextInput({ className, ...rest }: Omit<InputHTMLAttributes<HTMLInputElement>, "type">) {
  return <input type="text" className={join("field", className)} {...rest} />;
}

export function NumberInput({ className, ...rest }: Omit<InputHTMLAttributes<HTMLInputElement>, "type">) {
  return <input type="number" className={join("field field--number", className)} {...rest} />;
}

export function TextArea({ className, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={join("field", className)} {...rest} />;
}

export function rangeFillPercent(value: number, min: number, max: number): number {
  const width = max - min;
  if (!Number.isFinite(value) || !Number.isFinite(width) || width <= 0) return 0;
  return Math.min(PERCENT, Math.max(0, ((value - min) / width) * PERCENT));
}

export function RangeInput({ className, style, ...rest }: Omit<InputHTMLAttributes<HTMLInputElement>, "type">) {
  const fill = rangeFillPercent(Number(rest.value), Number(rest.min ?? 0), Number(rest.max ?? DEFAULT_RANGE_MAX));
  const fillStyle = { "--range-fill": `${fill}%`, ...style } as CSSProperties;
  return <input type="range" className={join("range", className)} style={fillStyle} {...rest} />;
}

export function Checkbox({ className, ...rest }: Omit<InputHTMLAttributes<HTMLInputElement>, "type">) {
  return <input type="checkbox" className={join("checkbox", className)} {...rest} />;
}

interface ColorInputProps {
  value: string;
  onChange: (value: string) => void;
}

export function ColorInput({ value, onChange }: ColorInputProps) {
  return (
    <label className="color-input">
      <input type="color" value={value} onChange={(e) => onChange(e.target.value)} />
      <span style={{ background: value }} />
    </label>
  );
}
