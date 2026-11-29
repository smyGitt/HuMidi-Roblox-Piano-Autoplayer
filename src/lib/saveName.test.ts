import { describe, expect, it } from "vitest";
import { defaultSaveName } from "./saveName";
import { stripMidiExtension } from "./midiName";

describe("defaultSaveName", () => {
  it("is the file name without its MIDI extension and nothing else", () => {
    expect(defaultSaveName("song.mid")).toBe("song");
    expect(defaultSaveName("Song.MIDI")).toBe("Song");
  });

  it("keeps a name that has no MIDI extension", () => {
    expect(defaultSaveName("notes")).toBe("notes");
  });

  it("is the same every time, with no digits added", () => {
    expect(defaultSaveName("song.mid")).toBe(defaultSaveName("song.mid"));
  });
});

describe("stripMidiExtension", () => {
  it("only strips a trailing .mid or .midi", () => {
    expect(stripMidiExtension("a.mid.txt")).toBe("a.mid.txt");
    expect(stripMidiExtension("a.mid")).toBe("a");
    expect(stripMidiExtension("a.midi")).toBe("a");
  });
});
