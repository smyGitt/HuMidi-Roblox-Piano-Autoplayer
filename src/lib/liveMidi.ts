/** Playing a real MIDI keyboard: the switches, and what has been played. */

export interface LiveNote {
  pitch: number;
  velocity: number;
  /** `performance.now()` in seconds. */
  start: number;
  /** Unset while the key is down. */
  end?: number;
}

export interface LiveSettings {
  listen: boolean;
  /** Whether the game hears it. Never saved, so nothing types by surprise. */
  send: boolean;
  /** Empty for every device. */
  device: string;
}

const PEDAL = 255;
/** How long a released note is kept, in seconds; longer than any screen shows. */
const KEEP = 30;
/** Silence after which the next key brings the visualizer up again. */
const IDLE = 5;
const KEY = "humidi.liveMidi";

function saved(): LiveSettings {
  try {
    const { listen, device } = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    return { listen: listen === true, send: false, device: typeof device === "string" ? device : "" };
  } catch {
    return { listen: false, send: false, device: "" };
  }
}

function store<T>(initial: T) {
  let value = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => value,
    set(next: T) {
      value = next;
      listeners.forEach((listener) => listener());
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}

export const liveSettings = store<LiveSettings>(saved());
export const livePedal = store(false);
export const liveNotes = store<readonly LiveNote[]>([]);
/** Counts the times playing starts after a silence. */
export const liveWake = store(0);

let lastPlayed = -Infinity;

export function setLiveSettings(patch: Partial<LiveSettings>) {
  const next = { ...liveSettings.get(), ...patch };
  if (!next.listen) next.send = false;
  liveSettings.set(next);
  if (!next.listen) {
    liveNotes.set([]);
    livePedal.set(false);
  }
  try {
    localStorage.setItem(KEY, JSON.stringify({ listen: next.listen, device: next.device }));
  } catch {
    // The choice just won't survive a restart.
  }
}

export function hearNote(pitch: number, velocity: number, now = performance.now() / 1000) {
  if (!liveSettings.get().listen) return;
  if (pitch === PEDAL) {
    if (livePedal.get() !== velocity >= 64) livePedal.set(velocity >= 64);
    return;
  }
  const kept = liveNotes
    .get()
    .filter((n) => n.end === undefined || now - n.end < KEEP)
    // A key going down or up both end what that key was doing.
    .map((n) => (n.pitch === pitch && n.end === undefined ? { ...n, end: now } : n));
  if (velocity > 0) kept.push({ pitch, velocity, start: now });
  liveNotes.set(kept);
  if (velocity > 0) {
    if (now - lastPlayed > IDLE) liveWake.set(liveWake.get() + 1);
    lastPlayed = now;
  }
}
