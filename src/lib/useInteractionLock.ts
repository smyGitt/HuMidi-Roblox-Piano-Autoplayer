import { useEffect, useState } from "react";
import { deriveUiLocked, setUiLocked, UNLOCK_HOLD_MS } from "./interactionLock";

/** Where a focused element may stay while the lock is on: the media controls. */
const LIVE_SELECTOR = ".transport-bar__controls, .transport-bar__scrubber-row";

/**
 * Locks the app while a song plays. Returns whether the lock is on. When it turns on, open menus close (they listen for
 * Escape), modals close (the Modal watches the shared flag) and focus leaves anything that is about to go inert.
 * Holding Escape for a second unlocks until playback stops, so the UI can never get stuck.
 */
export function useInteractionLock(running: boolean, dialogOpen: boolean): boolean {
  const [forcedUnlock, setForcedUnlock] = useState(false);
  const locked = deriveUiLocked({ running, dialogOpen, forcedUnlock });

  useEffect(() => {
    if (!running) setForcedUnlock(false);
  }, [running]);

  useEffect(() => {
    setUiLocked(locked);
    if (!locked) return;
    // Menus close on Escape. The event is untrusted, so the hold failsafe below ignores it.
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    const active = document.activeElement;
    if (active instanceof HTMLElement && !active.closest(LIVE_SELECTOR)) active.blur();
  }, [locked]);

  useEffect(() => () => setUiLocked(false), []);

  useEffect(() => {
    if (!locked) return;
    let timer: number | undefined;
    function down(e: KeyboardEvent) {
      if (e.key !== "Escape" || !e.isTrusted || e.repeat) return;
      timer = window.setTimeout(() => setForcedUnlock(true), UNLOCK_HOLD_MS);
    }
    function up(e: KeyboardEvent) {
      if (e.key === "Escape") window.clearTimeout(timer);
    }
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, [locked]);

  return locked;
}
