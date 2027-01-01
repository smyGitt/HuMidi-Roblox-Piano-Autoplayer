import { describe, expect, it } from "vitest";
import { songsNeedingSaves, usableSave } from "./saveNeeds";
import type { Playlist } from "./playlists";
import type { SongSaveRow } from "./songSaves";

const save = (path: string, songId: string, created = "2026-01-01T00:00:00+00:00"): SongSaveRow => ({
  path,
  filename: `${path}.json`,
  song_id: songId,
  song_name: songId,
  created,
});

const playlist = (savePaths?: Record<string, string>): Playlist => ({
  id: "p",
  name: "Mix",
  songIds: ["a", "b"],
  shuffle: false,
  ...(savePaths ? { savePaths } : {}),
});

describe("usableSave", () => {
  it("prefers the stored save when it is still on disk", () => {
    const saves = [save("new", "a", "2026-02-01T00:00:00+00:00"), save("old", "a")];
    expect(usableSave(playlist({ a: "old" }), "a", saves)?.path).toBe("old");
  });

  it("falls back to the newest save when the stored one is gone", () => {
    const saves = [save("old", "a"), save("new", "a", "2026-02-01T00:00:00+00:00")];
    expect(usableSave(playlist({ a: "deleted" }), "a", saves)?.path).toBe("new");
  });

  it("uses the newest save when nothing is stored", () => {
    expect(usableSave(playlist(), "a", [save("only", "a")])?.path).toBe("only");
  });

  it("is null when the song has no save at all", () => {
    expect(usableSave(playlist({ a: "deleted" }), "a", [save("other", "b")])).toBeNull();
  });

  it("ignores a stored save that belongs to another song's file", () => {
    expect(usableSave(playlist({ a: "other" }), "a", [save("other", "b")])).toBeNull();
  });
});

describe("songsNeedingSaves", () => {
  it("lists nothing when every song has a save", () => {
    expect(songsNeedingSaves(playlist(), ["a", "b"], [save("x", "a"), save("y", "b")])).toEqual([]);
  });

  it("lists every song when none has a save", () => {
    expect(songsNeedingSaves(playlist(), ["a", "b"], [])).toEqual(["a", "b"]);
  });

  it("lists only the songs without a save, in the order given", () => {
    expect(songsNeedingSaves(playlist(), ["b", "a"], [save("x", "a")])).toEqual(["b"]);
  });

  it("lists nothing for an empty playlist", () => {
    expect(songsNeedingSaves(playlist(), [], [save("x", "a")])).toEqual([]);
  });
});
