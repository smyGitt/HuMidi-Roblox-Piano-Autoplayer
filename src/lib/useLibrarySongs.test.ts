import { renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useLibrarySongs } from "./useLibrarySongs";

const tauriMocks = vi.hoisted(() => ({
  isTauri: vi.fn(() => true),
  listSongFolders: vi.fn(),
  getSongThumbnails: vi.fn(),
}));
vi.mock("./tauri", () => tauriMocks);

beforeEach(() => {
  tauriMocks.isTauri.mockReturnValue(true);
  tauriMocks.listSongFolders.mockReset().mockResolvedValue([]);
  tauriMocks.getSongThumbnails.mockReset().mockResolvedValue({});
});

describe("useLibrarySongs", () => {
  it("stays empty outside the desktop app", () => {
    tauriMocks.isTauri.mockReturnValue(false);
    const { result } = renderHook(() => useLibrarySongs());
    expect(result.current.songs).toEqual([]);
    expect(tauriMocks.listSongFolders).not.toHaveBeenCalled();
  });

  it("lists the library songs, marking which can be played, with their pictures", async () => {
    tauriMocks.listSongFolders.mockResolvedValue([
      { song_id: "m", name: "Moon", midi_path: "C:\\moon.mid", source: "midi" },
      { song_id: "t", name: "Sheet", midi_path: null, source: "text_sheet" },
      { song_id: "e", name: "Empty", midi_path: null, source: "midi" },
    ]);
    tauriMocks.getSongThumbnails.mockResolvedValue({ m: "moon.png" });
    const { result } = renderHook(() => useLibrarySongs());
    await waitFor(() => expect(result.current.songs).toHaveLength(3));
    expect(result.current.songs.map((s) => [s.songId, s.name, s.playable])).toEqual([
      ["m", "Moon", true],
      ["t", "Sheet", true],
      ["e", "Empty", false],
    ]);
    await waitFor(() => expect(result.current.thumbnails).toEqual({ m: "moon.png" }));
    expect(tauriMocks.getSongThumbnails).toHaveBeenCalledWith(["m", "t", "e"]);
  });

  it("an empty library has no pictures to ask for", async () => {
    const { result } = renderHook(() => useLibrarySongs());
    await waitFor(() => expect(tauriMocks.listSongFolders).toHaveBeenCalled());
    expect(result.current.thumbnails).toEqual({});
    expect(tauriMocks.getSongThumbnails).not.toHaveBeenCalled();
  });

  it("a failing library read leaves the list empty", async () => {
    tauriMocks.listSongFolders.mockRejectedValue(new Error("no"));
    const { result } = renderHook(() => useLibrarySongs());
    await waitFor(() => expect(tauriMocks.listSongFolders).toHaveBeenCalled());
    expect(result.current.songs).toEqual([]);
  });

  it("failing pictures leave the songs without any", async () => {
    tauriMocks.listSongFolders.mockResolvedValue([{ song_id: "m", name: "Moon", midi_path: "x.mid", source: "midi" }]);
    tauriMocks.getSongThumbnails.mockRejectedValue(new Error("no"));
    const { result } = renderHook(() => useLibrarySongs());
    await waitFor(() => expect(result.current.songs).toHaveLength(1));
    expect(result.current.thumbnails).toEqual({});
  });

  it("reads again when the refresh key changes", async () => {
    const { rerender } = renderHook(({ key }) => useLibrarySongs(key), { initialProps: { key: 0 } });
    await waitFor(() => expect(tauriMocks.listSongFolders).toHaveBeenCalledTimes(1));
    rerender({ key: 1 });
    await waitFor(() => expect(tauriMocks.listSongFolders).toHaveBeenCalledTimes(2));
  });
});
