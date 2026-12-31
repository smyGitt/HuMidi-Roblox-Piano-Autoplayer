import { afterEach, describe, expect, it, vi } from "vitest";
import { deriveUiLocked, isUiLocked, onUiLocked, setUiLocked } from "./interactionLock";

describe("deriveUiLocked", () => {
  it("locks only while a song is running", () => {
    expect(deriveUiLocked({ running: true, dialogOpen: false, forcedUnlock: false })).toBe(true);
    expect(deriveUiLocked({ running: false, dialogOpen: false, forcedUnlock: false })).toBe(false);
  });

  it("stays unlocked while an engine dialog is showing", () => {
    expect(deriveUiLocked({ running: true, dialogOpen: true, forcedUnlock: false })).toBe(false);
  });

  it("the Escape failsafe unlocks", () => {
    expect(deriveUiLocked({ running: true, dialogOpen: false, forcedUnlock: true })).toBe(false);
  });
});

describe("the shared lock flag", () => {
  afterEach(() => setUiLocked(false));

  it("tells listeners only when the lock turns on", () => {
    const listener = vi.fn();
    const off = onUiLocked(listener);
    setUiLocked(true);
    setUiLocked(true);
    expect(listener).toHaveBeenCalledTimes(1);
    setUiLocked(false);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(isUiLocked()).toBe(false);
    off();
  });
});
