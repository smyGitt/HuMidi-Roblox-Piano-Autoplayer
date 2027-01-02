import type { PointerEvent as ReactPointerEvent } from "react";

/** Pointer travel before a press counts as a drag rather than a click. */
const THRESHOLD = 5;

interface DragHandlers {
  onStart?: () => void;
  onMove: (e: PointerEvent) => void;
  /** `dropped` is false when the drag was cancelled. */
  onEnd: (e: PointerEvent, dropped: boolean) => void;
}

/** Follows a press; a plain click is left alone. Returns a function that abandons it. */
export function pointerDrag(press: ReactPointerEvent, { onStart, onMove, onEnd }: DragHandlers): () => void {
  if (press.button !== 0) return () => {};
  press.preventDefault();
  const { clientX, clientY } = press;
  let dragging = false;
  const move = (e: PointerEvent) => {
    if (!dragging) {
      if (Math.hypot(e.clientX - clientX, e.clientY - clientY) < THRESHOLD) return;
      dragging = true;
      onStart?.();
    }
    onMove(e);
  };
  const stop = () => {
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", end);
    window.removeEventListener("pointercancel", end);
  };
  const end = (e: PointerEvent) => {
    stop();
    if (!dragging) return;
    // The release would otherwise click whatever is under it.
    const swallow = (click: Event) => click.stopPropagation();
    window.addEventListener("click", swallow, { capture: true, once: true });
    setTimeout(() => window.removeEventListener("click", swallow, { capture: true }));
    onEnd(e, e.type === "pointerup");
  };
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", end);
  window.addEventListener("pointercancel", end);
  return stop;
}
