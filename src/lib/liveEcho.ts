/** Whether the player's typing is being echoed. Deliberately not saved. */
let on = false;
const listeners = new Set<() => void>();

export const liveEcho = {
  get: () => on,
  set(next: boolean) {
    if (next === on) return;
    on = next;
    listeners.forEach((listener) => listener());
  },
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  },
};
