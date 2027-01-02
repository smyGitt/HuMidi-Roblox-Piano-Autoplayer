import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { PLAYLISTS_KEY, PlaylistsProvider, usePlaylists } from "./PlaylistsContext";

const SAVE_DELAY_MS = 300;

const tauriMocks = vi.hoisted(() => ({
  isTauri: vi.fn(() => true),
  loadAppConfig: vi.fn<() => Promise<Record<string, unknown>>>(),
  saveAppConfig: vi.fn<(patch: Record<string, unknown>) => Promise<void>>(),
}));
vi.mock("../lib/tauri", () => tauriMocks);

function wrapper({ children }: { children: ReactNode }) {
  return <PlaylistsProvider>{children}</PlaylistsProvider>;
}

async function flush() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  tauriMocks.loadAppConfig.mockReset().mockResolvedValue({});
  tauriMocks.saveAppConfig.mockReset().mockResolvedValue(undefined);
});

describe("usePlaylists without a provider", () => {
  it("is an empty, inert list", () => {
    const { result } = renderHook(() => usePlaylists());
    expect(result.current.playlists).toEqual([]);
    expect(result.current.create()).toBe("");
    act(() => {
      result.current.rename("a", "b");
      result.current.remove("a");
      result.current.addSongs("a", ["s"]);
      result.current.removeSong("a", "s");
      result.current.moveSong("a", 0, 1);
      result.current.setShuffle("a", true);
      result.current.setSongSave("a", "s", "x.json");
    });
    expect(result.current.playlists).toEqual([]);
  });
});

describe("PlaylistsProvider", () => {
  it("restores the saved playlists", async () => {
    tauriMocks.loadAppConfig.mockResolvedValue({
      [PLAYLISTS_KEY]: [{ id: "a", name: "Mix", songIds: ["s1"], shuffle: false }],
    });
    const { result } = renderHook(() => usePlaylists(), { wrapper });
    await flush();
    expect(result.current.playlists.map((p) => p.name)).toEqual(["Mix"]);
  });

  it("create returns the new id, names it by default and saves it", async () => {
    const { result } = renderHook(() => usePlaylists(), { wrapper });
    await flush();
    let id = "";
    act(() => {
      id = result.current.create();
    });
    expect(id).not.toBe("");
    expect(result.current.playlists).toEqual([{ id, name: "New playlist", songIds: [], shuffle: false }]);
    act(() => void vi.advanceTimersByTime(SAVE_DELAY_MS * 2));
    expect(tauriMocks.saveAppConfig).toHaveBeenCalledWith({ [PLAYLISTS_KEY]: result.current.playlists });
  });

  it("create can name the playlist and start it with songs", async () => {
    const { result } = renderHook(() => usePlaylists(), { wrapper });
    await flush();
    act(() => {
      result.current.create("Jazz", ["a", "b"]);
    });
    expect(result.current.playlists[0]).toMatchObject({ name: "Jazz", songIds: ["a", "b"] });
  });

  it("renames, adds, removes, moves, shuffles and deletes", async () => {
    const { result } = renderHook(() => usePlaylists(), { wrapper });
    await flush();
    let id = "";
    act(() => {
      id = result.current.create("One");
    });
    act(() => result.current.rename(id, "Two"));
    act(() => result.current.addSongs(id, ["a", "b", "c"]));
    act(() => result.current.removeSong(id, "b"));
    act(() => result.current.moveSong(id, 0, 1));
    act(() => result.current.setShuffle(id, true));
    act(() => result.current.setSongSave(id, "c", "c.json"));
    expect(result.current.playlists[0]).toEqual({ id, name: "Two", songIds: ["c", "a"], shuffle: true, savePaths: { c: "c.json" } });
    act(() => result.current.setSongSave(id, "c", null));
    expect(result.current.playlists[0]).toEqual({ id, name: "Two", songIds: ["c", "a"], shuffle: true });
    act(() => result.current.remove(id));
    expect(result.current.playlists).toEqual([]);
  });

  it("two creates in one tick both land", async () => {
    const { result } = renderHook(() => usePlaylists(), { wrapper });
    await flush();
    act(() => {
      result.current.create();
      result.current.create();
    });
    expect(result.current.playlists.map((p) => p.name)).toEqual(["New playlist", "New playlist 2"]);
  });
});
