import { useEffect, useRef } from "react";

const DEFAULT_DELAY_MS = 280;

/**
 * Closes an open dropdown a short while after the pointer has left it. `isInside` says whether an element
 * belongs to the dropdown's region (its trigger button plus its panel, which count as one). Re-entering the
 * region cancels the pending close, and a menu with keyboard focus inside it is left open. A pointer that
 * never moves off the trigger never starts the timer.
 */
export function useHoverClose(
  open: boolean,
  onClose: () => void,
  isInside: (target: Element) => boolean,
  delayMs: number = DEFAULT_DELAY_MS,
) {
  const closeRef = useRef(onClose);
  const insideRef = useRef(isInside);
  closeRef.current = onClose;
  insideRef.current = isInside;

  useEffect(() => {
    if (!open) return;
    let timer: number | undefined;

    function cancel() {
      if (timer !== undefined) {
        window.clearTimeout(timer);
        timer = undefined;
      }
    }

    function onMove(event: PointerEvent) {
      const target = event.target instanceof Element ? event.target : null;
      if (target && insideRef.current(target)) {
        cancel();
        return;
      }
      if (timer !== undefined) return;
      timer = window.setTimeout(() => {
        timer = undefined;
        if (document.activeElement?.closest('[role="menu"]')) return;
        closeRef.current();
      }, delayMs);
    }

    document.addEventListener("pointermove", onMove);
    return () => {
      cancel();
      document.removeEventListener("pointermove", onMove);
    };
  }, [open, delayMs]);
}
