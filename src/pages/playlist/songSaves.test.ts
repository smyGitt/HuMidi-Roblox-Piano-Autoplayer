import { describe, expect, it } from "vitest";
import { newestSaveOf, saveLabel, savesOfSong } from "./songSaves";

const row = (path: string, song_id: string, created: string) => ({ path, filename: path.split("\\").pop()!, song_id, song_name: song_id, created });

describe("songSaves", () => {
  const saves = [
    row("C:\\s\\old.json", "a", "2026-01-01T00:00:00Z"),
    row("C:\\s\\new.json", "a", "2026-03-01T00:00:00Z"),
    row("C:\\s\\other.json", "b", "2026-05-01T00:00:00Z"),
    row("C:\\s\\bad.json", "a", "not a date"),
    { ...row("C:\\s\\legacy.json", "", "2026-02-01T00:00:00Z"), song_name: "a" },
  ];

  it("savesOfSong lists a song's saves newest first, unreadable dates last", () => {
    expect(savesOfSong(saves, "a").map((s) => s.filename)).toEqual(["new.json", "legacy.json", "old.json", "bad.json"]);
  });

  it("savesOfSong is empty for a song with no saves", () => {
    expect(savesOfSong(saves, "zz")).toEqual([]);
  });

  it("newestSaveOf is the first of them, or null", () => {
    expect(newestSaveOf(saves, "a")?.filename).toBe("new.json");
    expect(newestSaveOf(saves, "zz")).toBeNull();
  });

  it("saveLabel drops the .json extension in any case", () => {
    expect(saveLabel("Moon.json")).toBe("Moon");
    expect(saveLabel("Moon.JSON")).toBe("Moon");
    expect(saveLabel("Moon")).toBe("Moon");
  });
});
