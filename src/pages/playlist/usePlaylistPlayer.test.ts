import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { usePlaylistPlayer } from "./usePlaylistPlayer";
import type { Playlist } from "./playlists";

const playlist: Playlist = { id: "p", name: "Mix", songIds: ["a", "b", "c"], shuffle: false };
const never = () => 0;

function setup(loaded: (id: string) => boolean = () => true) {
  const loadSong = vi.fn((_id: string, _playlistId: string) => Promise.resolve(true));
  const view = renderHook(
    ({ finishedCount }) => usePlaylistPlayer({ finishedCount, loadSong, isSongLoaded: loaded, random: never }),
    { initialProps: { finishedCount: 0 } },
  );
  return { loadSong, ...view };
}

describe("usePlaylistPlayer", () => {
  it("is idle until a playlist is started", () => {
    const { result } = setup();
    expect(result.current.nowPlayingSongId).toBeNull();
    expect(result.current.playlistId).toBeNull();
    expect(result.current.hasNext).toBe(false);
    expect(result.current.hasPrevious).toBe(false);
  });

  it("start loads the first song and reports what is playing", () => {
    const { result, loadSong } = setup();
    act(() => result.current.start(playlist, playlist.songIds));
    expect(loadSong).toHaveBeenCalledWith("a", "p");
    expect(result.current.nowPlayingSongId).toBe("a");
    expect(result.current.playlistId).toBe("p");
    expect(result.current.hasNext).toBe(true);
    expect(result.current.hasPrevious).toBe(false);
  });

  it("start can begin at a chosen song", () => {
    const { result, loadSong } = setup();
    act(() => result.current.start(playlist, playlist.songIds, "b"));
    expect(loadSong).toHaveBeenCalledWith("b", "p");
    expect(result.current.hasPrevious).toBe(true);
  });

  it("start with nothing playable does nothing", () => {
    const { result, loadSong } = setup();
    act(() => result.current.start(playlist, []));
    expect(loadSong).not.toHaveBeenCalled();
    expect(result.current.nowPlayingSongId).toBeNull();
  });

  it("a finished song moves on to the next one", () => {
    const { result, loadSong, rerender } = setup();
    act(() => result.current.start(playlist, playlist.songIds));
    rerender({ finishedCount: 1 });
    expect(loadSong).toHaveBeenLastCalledWith("b", "p");
    expect(result.current.nowPlayingSongId).toBe("b");
    rerender({ finishedCount: 2 });
    expect(result.current.nowPlayingSongId).toBe("c");
  });

  it("the last song finishing ends the playlist", () => {
    const { result, loadSong, rerender } = setup();
    act(() => result.current.start(playlist, playlist.songIds, "c"));
    loadSong.mockClear();
    rerender({ finishedCount: 1 });
    expect(loadSong).not.toHaveBeenCalled();
    expect(result.current.nowPlayingSongId).toBeNull();
  });

  it("a finish while no playlist is playing does nothing", () => {
    const { result, loadSong, rerender } = setup();
    rerender({ finishedCount: 1 });
    expect(loadSong).not.toHaveBeenCalled();
    expect(result.current.nowPlayingSongId).toBeNull();
  });

  it("a finish of some other song the person loaded leaves the playlist where it is", () => {
    const { result, loadSong, rerender } = setup(() => false);
    act(() => result.current.start(playlist, playlist.songIds));
    loadSong.mockClear();
    rerender({ finishedCount: 1 });
    expect(loadSong).not.toHaveBeenCalled();
    expect(result.current.nowPlayingSongId).toBe("a");
  });

  it("the same finish count rendered again does not advance twice", () => {
    const { result, rerender } = setup();
    act(() => result.current.start(playlist, playlist.songIds));
    rerender({ finishedCount: 1 });
    rerender({ finishedCount: 1 });
    expect(result.current.nowPlayingSongId).toBe("b");
  });

  it("next and previous step through the songs and stop at the ends", () => {
    const { result, loadSong } = setup();
    act(() => result.current.start(playlist, playlist.songIds, "b"));
    act(() => result.current.previous());
    expect(result.current.nowPlayingSongId).toBe("a");
    expect(loadSong).toHaveBeenLastCalledWith("a", "p");
    loadSong.mockClear();
    act(() => result.current.previous());
    expect(loadSong).not.toHaveBeenCalled();
    expect(result.current.nowPlayingSongId).toBe("a");
    act(() => result.current.next());
    act(() => result.current.next());
    expect(result.current.nowPlayingSongId).toBe("c");
    act(() => result.current.next());
    expect(result.current.nowPlayingSongId).toBeNull();
  });

  it("stop clears the playlist", () => {
    const { result } = setup();
    act(() => result.current.start(playlist, playlist.songIds));
    act(() => result.current.stop());
    expect(result.current.nowPlayingSongId).toBeNull();
    expect(result.current.playlistId).toBeNull();
  });

  it("shuffle uses the playlist's own shuffle setting", () => {
    const { result } = setup();
    act(() => result.current.start({ ...playlist, shuffle: true }, playlist.songIds, "b"));
    expect(result.current.nowPlayingSongId).toBe("b");
    expect(result.current.hasPrevious).toBe(false);
  });

  it("repeat all wraps from the last song to the first", () => {
    const { result, loadSong, rerender } = setup();
    act(() => result.current.toggleRepeat());
    expect(result.current.repeat).toBe("all");
    act(() => result.current.start(playlist, playlist.songIds, "c"));
    expect(result.current.hasNext).toBe(true);
    rerender({ finishedCount: 1 });
    expect(loadSong).toHaveBeenLastCalledWith("a", "p");
    expect(result.current.nowPlayingSongId).toBe("a");
  });

  it("repeat one reloads the finished song, but next still moves on", () => {
    const { result, loadSong, rerender } = setup();
    act(() => result.current.toggleRepeat());
    act(() => result.current.toggleRepeat());
    expect(result.current.repeat).toBe("one");
    act(() => result.current.start(playlist, playlist.songIds));
    loadSong.mockClear();
    rerender({ finishedCount: 1 });
    expect(loadSong).toHaveBeenCalledTimes(1);
    expect(loadSong).toHaveBeenLastCalledWith("a", "p");
    expect(result.current.nowPlayingSongId).toBe("a");
    act(() => result.current.next());
    expect(result.current.nowPlayingSongId).toBe("b");
  });

  it("toggling repeat three times returns to off", () => {
    const { result } = setup();
    act(() => result.current.toggleRepeat());
    act(() => result.current.toggleRepeat());
    act(() => result.current.toggleRepeat());
    expect(result.current.repeat).toBe("off");
  });

  it("a song added to play next plays before the order and the order then continues", () => {
    const { result, loadSong, rerender } = setup();
    act(() => result.current.start(playlist, playlist.songIds));
    act(() => result.current.playNext("c"));
    expect(result.current.upNext).toEqual(["c"]);
    expect(result.current.hasNext).toBe(true);
    rerender({ finishedCount: 1 });
    expect(loadSong).toHaveBeenLastCalledWith("c", "p");
    expect(result.current.nowPlayingSongId).toBe("c");
    expect(result.current.upNext).toEqual([]);
    rerender({ finishedCount: 2 });
    expect(result.current.nowPlayingSongId).toBe("b");
  });

  it("added to the queue plays after songs already queued, play next jumps ahead of them", () => {
    const { result } = setup();
    act(() => result.current.start(playlist, playlist.songIds));
    act(() => result.current.addToQueue("b"));
    act(() => result.current.addToQueue("c"));
    act(() => result.current.playNext("a"));
    expect(result.current.upNext).toEqual(["a", "b", "c"]);
  });

  it("clearQueue empties the up next list", () => {
    const { result } = setup();
    act(() => result.current.start(playlist, playlist.songIds));
    act(() => result.current.addToQueue("b"));
    act(() => result.current.clearQueue());
    expect(result.current.upNext).toEqual([]);
  });

  it("queueing with nothing playing does nothing", () => {
    const { result } = setup();
    act(() => result.current.addToQueue("b"));
    act(() => result.current.playNext("b"));
    expect(result.current.upNext).toEqual([]);
  });

  it("previous from a queued song goes back to the order song", () => {
    const { result, loadSong } = setup();
    act(() => result.current.start(playlist, playlist.songIds, "b"));
    act(() => result.current.playNext("c"));
    act(() => result.current.next());
    expect(result.current.nowPlayingSongId).toBe("c");
    act(() => result.current.previous());
    expect(result.current.nowPlayingSongId).toBe("b");
    expect(loadSong).toHaveBeenLastCalledWith("b", "p");
  });

  it("stop keeps the repeat mode but drops the queue", () => {
    const { result } = setup();
    act(() => result.current.toggleRepeat());
    act(() => result.current.start(playlist, playlist.songIds));
    act(() => result.current.addToQueue("b"));
    act(() => result.current.stop());
    expect(result.current.repeat).toBe("all");
    expect(result.current.upNext).toEqual([]);
  });
});

describe("usePlaylistPlayer skipping songs that fail to load", () => {
  function setupFailing(failing: string[], requestPlay = vi.fn()) {
    const loadSong = vi.fn((id: string, _playlistId: string) => Promise.resolve(!failing.includes(id)));
    const view = renderHook(
      ({ finishedCount }) =>
        usePlaylistPlayer({ finishedCount, loadSong, isSongLoaded: () => true, random: never, requestPlay }),
      { initialProps: { finishedCount: 0 } },
    );
    return { loadSong, requestPlay, ...view };
  }

  async function flush() {
    await act(async () => {
      for (let i = 0; i < 12; i += 1) await Promise.resolve();
    });
  }

  it("asks for play once the song is loaded", async () => {
    const { result, requestPlay } = setupFailing([]);
    act(() => result.current.start(playlist, playlist.songIds));
    await flush();
    expect(requestPlay).toHaveBeenCalledTimes(1);
  });

  it("a failing first song is skipped and the next one plays", async () => {
    const { result, loadSong, requestPlay } = setupFailing(["a"]);
    act(() => result.current.start(playlist, playlist.songIds));
    await flush();
    expect(loadSong.mock.calls.map((c) => c[0])).toEqual(["a", "b"]);
    expect(result.current.nowPlayingSongId).toBe("b");
    expect(requestPlay).toHaveBeenCalledTimes(1);
  });

  it("a failing middle song is skipped when the one before it finishes", async () => {
    const { result, loadSong, rerender } = setupFailing(["b"]);
    act(() => result.current.start(playlist, playlist.songIds));
    await flush();
    rerender({ finishedCount: 1 });
    await flush();
    expect(loadSong.mock.calls.map((c) => c[0])).toEqual(["a", "b", "c"]);
    expect(result.current.nowPlayingSongId).toBe("c");
  });

  it("a load that throws counts as a failure", async () => {
    const loadSong = vi.fn((id: string) => (id === "a" ? Promise.reject(new Error("boom")) : Promise.resolve(true)));
    const { result } = renderHook(() => usePlaylistPlayer({ finishedCount: 0, loadSong, isSongLoaded: () => true, random: never }));
    act(() => result.current.start(playlist, playlist.songIds));
    await flush();
    expect(result.current.nowPlayingSongId).toBe("b");
  });

  it("when the last song fails the playlist stops", async () => {
    const { result, loadSong } = setupFailing(["c"]);
    act(() => result.current.start(playlist, playlist.songIds, "c"));
    await flush();
    expect(loadSong).toHaveBeenCalledTimes(1);
    expect(result.current.playlistId).toBeNull();
  });

  it("when every song fails it tries each once and stops, without asking for play", async () => {
    const { result, loadSong, requestPlay } = setupFailing(["a", "b", "c"]);
    act(() => result.current.start(playlist, playlist.songIds));
    await flush();
    expect(loadSong.mock.calls.map((c) => c[0])).toEqual(["a", "b", "c"]);
    expect(result.current.playlistId).toBeNull();
    expect(requestPlay).not.toHaveBeenCalled();
  });

  it("repeat all stops when every song fails instead of looping", async () => {
    const { result, loadSong } = setupFailing(["a", "b", "c"]);
    act(() => result.current.toggleRepeat());
    act(() => result.current.start(playlist, playlist.songIds));
    await flush();
    expect(loadSong).toHaveBeenCalledTimes(3);
    expect(result.current.playlistId).toBeNull();
  });

  it("repeat all still wraps past a failing song", async () => {
    const { result, loadSong, rerender } = setupFailing(["b"]);
    act(() => result.current.toggleRepeat());
    act(() => result.current.start(playlist, playlist.songIds, "c"));
    await flush();
    rerender({ finishedCount: 1 });
    await flush();
    expect(loadSong.mock.calls.map((c) => c[0])).toEqual(["c", "a"]);
  });

  it("repeat one moves on from a song that fails on its replay instead of looping on it", async () => {
    let failB = false;
    const loadSong = vi.fn((id: string) => Promise.resolve(!(failB && id === "b")));
    const { result, rerender } = renderHook(
      ({ finishedCount }) => usePlaylistPlayer({ finishedCount, loadSong, isSongLoaded: () => true, random: never }),
      { initialProps: { finishedCount: 0 } },
    );
    act(() => result.current.toggleRepeat());
    act(() => result.current.toggleRepeat());
    act(() => result.current.start(playlist, playlist.songIds, "b"));
    await flush();
    failB = true;
    rerender({ finishedCount: 1 });
    await flush();
    expect(loadSong.mock.calls.map((c) => c[0])).toEqual(["b", "b", "c"]);
    expect(result.current.nowPlayingSongId).toBe("c");
  });

  it("a failing play next song is skipped and the order goes on", async () => {
    const { result, loadSong, rerender } = setupFailing(["x"]);
    act(() => result.current.start(playlist, playlist.songIds));
    await flush();
    act(() => result.current.playNext("x"));
    rerender({ finishedCount: 1 });
    await flush();
    expect(loadSong.mock.calls.map((c) => c[0])).toEqual(["a", "x", "b"]);
    expect(result.current.upNext).toEqual([]);
  });

  it("stopping while a failing song loads does not start the next one", async () => {
    let release: (ok: boolean) => void = () => {};
    const loadSong = vi.fn(() => new Promise<boolean>((resolve) => (release = resolve)));
    const { result } = renderHook(() => usePlaylistPlayer({ finishedCount: 0, loadSong, isSongLoaded: () => true, random: never }));
    act(() => result.current.start(playlist, playlist.songIds));
    act(() => result.current.stop());
    await act(async () => release(false));
    await flush();
    expect(loadSong).toHaveBeenCalledTimes(1);
    expect(result.current.playlistId).toBeNull();
  });

  it("a newer start wins over a failing load that was still pending", async () => {
    const pending: ((ok: boolean) => void)[] = [];
    const loadSong = vi.fn(() => new Promise<boolean>((resolve) => pending.push(resolve)));
    const { result } = renderHook(() => usePlaylistPlayer({ finishedCount: 0, loadSong, isSongLoaded: () => true, random: never }));
    act(() => result.current.start(playlist, playlist.songIds, "a"));
    act(() => result.current.start(playlist, playlist.songIds, "c"));
    await act(async () => pending[0](false));
    await flush();
    expect(loadSong).toHaveBeenCalledTimes(2);
    expect(result.current.nowPlayingSongId).toBe("c");
  });
});
