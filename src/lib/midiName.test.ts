import { describe, expect, it } from "vitest";
import { displayMidiName, stripMidiExtension } from "./midiName";

describe("stripMidiExtension", () => {
  it("removes .mid and .midi at the end, ignoring case", () => {
    expect(stripMidiExtension("Moonlight.mid")).toBe("Moonlight");
    expect(stripMidiExtension("Moonlight.midi")).toBe("Moonlight");
    expect(stripMidiExtension("Moonlight.MID")).toBe("Moonlight");
    expect(stripMidiExtension("Moonlight.MiDi")).toBe("Moonlight");
  });

  it("leaves names without the extension at the end alone", () => {
    expect(stripMidiExtension("Moonlight")).toBe("Moonlight");
    expect(stripMidiExtension("Moonlight.mid.txt")).toBe("Moonlight.mid.txt");
    expect(stripMidiExtension("my.midi.song")).toBe("my.midi.song");
    expect(stripMidiExtension("Moonlight.midix")).toBe("Moonlight.midix");
  });

  it("removes only one extension", () => {
    expect(stripMidiExtension("song.mid.mid")).toBe("song.mid");
  });
});

describe("displayMidiName", () => {
  it("strips the extension when hiding is on", () => {
    expect(displayMidiName("Moonlight.mid", true)).toBe("Moonlight");
    expect(displayMidiName("Moonlight.MIDI", true)).toBe("Moonlight");
  });

  it("returns the name untouched when hiding is off", () => {
    expect(displayMidiName("Moonlight.mid", false)).toBe("Moonlight.mid");
  });

  it("keeps a name that is only the extension, so the title is never empty", () => {
    expect(displayMidiName(".mid", true)).toBe(".mid");
    expect(displayMidiName(".midi", true)).toBe(".midi");
  });

  it("keeps an empty name empty", () => {
    expect(displayMidiName("", true)).toBe("");
  });

  it("keeps names without the extension", () => {
    expect(displayMidiName("Moonlight", true)).toBe("Moonlight");
  });
});
