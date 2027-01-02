import { describe, expect, it } from "vitest";
import { matchesQuery, matchesTag, showsPlaylists } from "./songFilter";

const midi = { midiPath: "C:\\a.mid", source: "midi" as const };
const emptyFolder = { midiPath: null, source: "midi" as const };
const sheet = { midiPath: null, source: "text_sheet" as const };

describe("matchesTag", () => {
  it("shows every song when no pill is active", () => {
    expect([midi, emptyFolder, sheet].map((s) => matchesTag(s, null))).toEqual([true, true, true]);
  });

  it("the MIDI pill shows only midi songs that have a MIDI file", () => {
    expect([midi, emptyFolder, sheet].map((s) => matchesTag(s, "MIDI"))).toEqual([true, false, false]);
  });

  it("the Text Sheet pill shows only text sheet songs", () => {
    expect([midi, emptyFolder, sheet].map((s) => matchesTag(s, "Text Sheet"))).toEqual([false, false, true]);
  });

  it("a text sheet song never matches the MIDI pill even if it somehow has a path", () => {
    expect(matchesTag({ midiPath: "C:\\a.mid", source: "text_sheet" }, "MIDI")).toBe(false);
  });

  it("the Playlist pill hides every song, because it lists playlists", () => {
    expect([midi, emptyFolder, sheet].map((s) => matchesTag(s, "Playlist"))).toEqual([false, false, false]);
  });
});

describe("showsPlaylists", () => {
  it("shows playlists with no pill and with the Playlist pill", () => {
    expect(showsPlaylists(null)).toBe(true);
    expect(showsPlaylists("Playlist")).toBe(true);
  });

  it("hides playlists under the MIDI and Text Sheet pills", () => {
    expect(showsPlaylists("MIDI")).toBe(false);
    expect(showsPlaylists("Text Sheet")).toBe(false);
  });
});

describe("matchesQuery", () => {
  it("matches everything for an empty or blank query", () => {
    expect(matchesQuery("Moonlight", "")).toBe(true);
    expect(matchesQuery("Moonlight", "   ")).toBe(true);
  });

  it("finds part of the name, ignoring case and surrounding spaces", () => {
    expect(matchesQuery("Moonlight Sonata", "LIGHT")).toBe(true);
    expect(matchesQuery("Moonlight Sonata", "  sonata ")).toBe(true);
  });

  it("does not match other names", () => {
    expect(matchesQuery("Moonlight Sonata", "etude")).toBe(false);
  });

  it("works with Korean names", () => {
    expect(matchesQuery("달빛 소나타", "소나")).toBe(true);
  });
});
