/**
 * The interaction lock: while a song is playing the app is typing into another window, so a stray click or key press
 * in this window must not disturb it. Everything but the media controls (and the global hotkeys, which the backend
 * reads) goes inert. This module holds the pure rule and a tiny shared flag the Modal reads.
 */

export interface LockInputs {
  /** A song is playing right now (started and not paused). */
  running: boolean;
  /** One of the engine's own dialogs (load failed, playback failed, permission, ...) is showing: it must stay usable. */
  dialogOpen: boolean;
  /** The user held Escape: the failsafe for a lock that got out of sync. Lasts until playback stops. */
  forcedUnlock: boolean;
}

export function deriveUiLocked({ running, dialogOpen, forcedUnlock }: LockInputs): boolean {
  return running && !dialogOpen && !forcedUnlock;
}

/** How long Escape has to be held to unlock by hand. */
export const UNLOCK_HOLD_MS = 1000;

let locked = false;
const changeListeners = new Set<() => void>();
const lockedListeners = new Set<() => void>();

export function isUiLocked(): boolean {
  return locked;
}

export function setUiLocked(next: boolean): void {
  if (next === locked) return;
  locked = next;
  changeListeners.forEach((listener) => listener());
  if (next) lockedListeners.forEach((listener) => listener());
}

/** For useSyncExternalStore. */
export function subscribeUiLock(listener: () => void): () => void {
  changeListeners.add(listener);
  return () => changeListeners.delete(listener);
}

/** Called each time the lock turns on (not when it is already on). */
export function onUiLocked(listener: () => void): () => void {
  lockedListeners.add(listener);
  return () => lockedListeners.delete(listener);
}
