import { describe, expect, it } from "vitest";
import { groupSavesBySong, withSongFolders } from "./groupSaves";

const save = (filepath: string, songId: string, songName = "Song") => ({ filepath, songId, songName });

describe("groupSavesBySong", () => {
  it("returns no folders for no saves", () => {
    expect(groupSavesBySong([])).toEqual([]);
  });

  it("puts saves of the same song in one folder, in the order they were given", () => {
    const groups = groupSavesBySong([save("a", "s1"), save("b", "s2"), save("c", "s1")]);
    expect(groups.map((g) => g.songId)).toEqual(["s1", "s2"]);
    expect(groups[0].saves.map((s) => s.filepath)).toEqual(["a", "c"]);
    expect(groups[1].saves.map((s) => s.filepath)).toEqual(["b"]);
  });

  it("names a folder after the song of its first save", () => {
    const groups = groupSavesBySong([save("a", "s1", "First name"), save("b", "s1", "Other name")]);
    expect(groups[0].songName).toBe("First name");
  });

  it("keeps different songs with the same name in separate folders", () => {
    expect(groupSavesBySong([save("a", "s1", "Same"), save("b", "s2", "Same")])).toHaveLength(2);
  });
});

describe("withSongFolders", () => {
  const folder = (song_id: string, name: string, midi_path: string | null, source: "midi" | "text_sheet" = "midi") => ({
    song_id,
    name,
    midi_path,
    source,
  });

  it("keeps save groups as they are when there are no song folders", () => {
    const groups = withSongFolders(groupSavesBySong([save("a", "s1", "Song")]), []);
    expect(groups.map((g) => [g.songId, g.songName, g.midiPath])).toEqual([["s1", "Song", null]]);
  });

  it("adds a song folder that has no saves, after the groups with saves", () => {
    const groups = withSongFolders(groupSavesBySong([save("a", "s1")]), [folder("f1", "New folder", null)]);
    expect(groups.map((g) => g.songId)).toEqual(["s1", "f1"]);
    expect(groups[1].saves).toEqual([]);
    expect(groups[1].songName).toBe("New folder");
  });

  it("does not repeat a song folder that already has saves, and takes its name and midi path", () => {
    const groups = withSongFolders(groupSavesBySong([save("a", "s1", "Old")]), [folder("s1", "New.mid", "C:\New.mid")]);
    expect(groups).toHaveLength(1);
    expect(groups[0].songName).toBe("New.mid");
    expect(groups[0].midiPath).toBe("C:\New.mid");
  });

  it("carries the source of a folder, and treats a group with no folder as midi", () => {
    const groups = withSongFolders(groupSavesBySong([save("a", "s1"), save("b", "s2")]), [
      folder("s1", "Sheet", null, "text_sheet"),
      folder("f1", "Empty sheet", null, "text_sheet"),
      folder("f2", "Empty midi", null),
    ]);
    expect(groups.map((g) => [g.songId, g.source])).toEqual([
      ["s1", "text_sheet"],
      ["s2", "midi"],
      ["f1", "text_sheet"],
      ["f2", "midi"],
    ]);
  });

  it("keeps the order of the song folders for the ones without saves", () => {
    const groups = withSongFolders([], [folder("b", "B", null), folder("a", "A", null)]);
    expect(groups.map((g) => g.songId)).toEqual(["b", "a"]);
  });
});
