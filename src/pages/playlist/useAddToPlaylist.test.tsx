import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { PlaylistsProvider, usePlaylists } from "../../state/PlaylistsContext";
import { useAddToPlaylist } from "./useAddToPlaylist";

const tauriMocks = vi.hoisted(() => ({
  isTauri: vi.fn(() => false),
  loadAppConfig: vi.fn(() => Promise.resolve({})),
  saveAppConfig: vi.fn(() => Promise.resolve()),
  getSaveDir: vi.fn(),
  listSaves: vi.fn(),
}));
vi.mock("../../lib/tauri", () => tauriMocks);

const wrapper = ({ children }: { children: ReactNode }) => <PlaylistsProvider>{children}</PlaylistsProvider>;
const row = (path: string, song_id: string, created: string) => ({ path, filename: path, song_id, song_name: song_id, created });

function setup(saves: ReturnType<typeof row>[]) {
  const source = { getSaveDir: () => Promise.resolve("dir"), listSaves: () => Promise.resolve(saves) };
  return renderHook(() => ({ add: useAddToPlaylist(source), api: usePlaylists() }), { wrapper });
}

describe("useAddToPlaylist", () => {
  it("adds the songs and gives each one its newest save", async () => {
    const { result } = setup([row("a1.json", "a", "2026-01-01"), row("a2.json", "a", "2026-02-01")]);
    let id = "";
    act(() => {
      id = result.current.api.create("Mix");
    });
    await act(async () => {
      await result.current.add(id, ["a", "b"]);
    });
    expect(result.current.api.playlists[0].songIds).toEqual(["a", "b"]);
    expect(result.current.api.playlists[0].savePaths).toEqual({ a: "a2.json" });
  });

  it("keeps a save the song already had in that playlist", async () => {
    const { result } = setup([row("a2.json", "a", "2026-02-01")]);
    let id = "";
    act(() => {
      id = result.current.api.create("Mix", ["a"]);
      result.current.api.setSongSave(id, "a", "mine.json");
    });
    await act(async () => {
      await result.current.add(id, ["a"]);
    });
    expect(result.current.api.playlists[0].savePaths).toEqual({ a: "mine.json" });
  });

  it("adding nothing does nothing", async () => {
    const { result } = setup([]);
    let id = "";
    act(() => {
      id = result.current.api.create("Mix");
    });
    await act(async () => {
      await result.current.add(id, []);
    });
    expect(result.current.api.playlists[0].songIds).toEqual([]);
  });
});
