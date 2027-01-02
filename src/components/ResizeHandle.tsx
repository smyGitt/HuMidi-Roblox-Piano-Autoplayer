import { useEffect, useRef, type KeyboardEvent, type PointerEvent } from "react";

const KEY_STEP = 16;

interface ResizeHandleProps {
  label: string;
  /** Which side of the window the panel sits on. */
  side: "left" | "right";
  width: number;
  min: number;
  max: number;
  onResize: (width: number) => void;
}

export function ResizeHandle({ label, side, width, min, max, onResize }: ResizeHandleProps) {
  const stop = useRef<() => void>(() => {});
  useEffect(() => () => stop.current(), []);
  const direction = side === "left" ? 1 : -1;
  const clamp = (value: number) => Math.round(Math.min(max, Math.max(min, value)));

  function start(event: PointerEvent) {
    if (event.button !== 0) return;
    event.preventDefault();
    const from = event.clientX;
    const move = (e: globalThis.PointerEvent) => onResize(clamp(width + (e.clientX - from) * direction));
    stop.current = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", stop.current);
      window.removeEventListener("pointercancel", stop.current);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", stop.current);
    window.addEventListener("pointercancel", stop.current);
  }

  function onKey(event: KeyboardEvent) {
    const step = event.key === "ArrowRight" ? KEY_STEP : event.key === "ArrowLeft" ? -KEY_STEP : 0;
    if (!step) return;
    event.preventDefault();
    onResize(clamp(width + step * direction));
  }

  return (
    <div
      className="resize-handle"
      role="separator"
      tabIndex={0}
      aria-label={label}
      aria-orientation="vertical"
      aria-valuenow={width}
      aria-valuemin={min}
      aria-valuemax={max}
      onPointerDown={start}
      onKeyDown={onKey}
    />
  );
}
