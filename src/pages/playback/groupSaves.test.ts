import { describe, expect, it } from "vitest";
import { groupSavesBySong } from "./groupSaves";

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
