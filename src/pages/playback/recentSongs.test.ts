import { describe, expect, it } from "vitest";
import { recentSongs, RECENT_LIMIT } from "./recentSongs";
import type { SongFolder } from "../../lib/tauri";

function save(songId: string, lastAccessed: string, songName = songId) {
  return { song_id: songId, song_name: songName, last_accessed: lastAccessed };
}

describe("recentSongs", () => {
  it("lists each song once, newest use first, by the newest of its saves", () => {
    const result = recentSongs(
      [
        save("a", "2026-01-01T10:00:00+00:00"),
        save("b", "2026-03-01T10:00:00+00:00"),
        save("a", "2026-05-01T10:00:00+00:00"),
      ],
      [],
    );
    expect(result.map((s) => s.songId)).toEqual(["a", "b"]);
    expect(result[0].lastPlayed).toBe("2026-05-01T10:00:00+00:00");
  });

  it("uses the folder name when the song has a folder, the save's song name otherwise", () => {
    const folders = [{ song_id: "a", name: "Renamed", midi_path: null }] as SongFolder[];
    const result = recentSongs([save("a", "2026-01-01T10:00:00", "Old name"), save("b", "2026-01-02T10:00:00", "Plain")], folders);
    expect(result.map((s) => s.name)).toEqual(["Plain", "Renamed"]);
  });

  it("falls back to the song name as the id when a save has no song id", () => {
    expect(recentSongs([save("", "2026-01-01T10:00:00", "Loose")], []).map((s) => s.songId)).toEqual(["Loose"]);
  });

  it("puts songs with an unreadable time last", () => {
    const result = recentSongs([save("a", "nonsense"), save("b", "2026-01-01T10:00:00")], []);
    expect(result.map((s) => s.songId)).toEqual(["b", "a"]);
  });

  it("keeps at most RECENT_LIMIT songs", () => {
    const many = Array.from({ length: RECENT_LIMIT + 5 }, (_, i) => save(`s${i}`, `2026-01-01T10:00:${String(i).padStart(2, "0")}`));
    const result = recentSongs(many, []);
    expect(result).toHaveLength(RECENT_LIMIT);
    expect(result[0].songId).toBe(`s${RECENT_LIMIT + 4}`);
  });

  it("is empty when there are no saves", () => {
    expect(recentSongs([], [])).toEqual([]);
  });
});
