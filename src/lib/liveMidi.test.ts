import { beforeEach, describe, expect, it } from "vitest";
import { hearNote, liveNotes, liveSettings, liveWake, setLiveSettings } from "./liveMidi";

describe("live MIDI", () => {
  beforeEach(() => {
    setLiveSettings({ listen: false });
    setLiveSettings({ listen: true });
  });

  it("holds a note until the key comes up and ignores the pedal", () => {
    hearNote(60, 90, 100);
    hearNote(255, 127, 100.1);
    expect(liveNotes.get()).toEqual([{ pitch: 60, velocity: 90, start: 100 }]);
    hearNote(60, 0, 101);
    expect(liveNotes.get()).toEqual([{ pitch: 60, velocity: 90, start: 100, end: 101 }]);
  });

  it("wakes the visualizer after a silence, not on every note", () => {
    const before = liveWake.get();
    hearNote(60, 90, 500);
    hearNote(62, 90, 501);
    hearNote(64, 90, 510);
    expect(liveWake.get()).toBe(before + 2);
  });

  it("stops sending and forgets the notes when listening is off", () => {
    setLiveSettings({ send: true });
    hearNote(60, 90, 900);
    setLiveSettings({ listen: false });
    expect(liveSettings.get().send).toBe(false);
    expect(liveNotes.get()).toEqual([]);
  });
});
