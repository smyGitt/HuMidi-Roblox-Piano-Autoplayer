import { describe, expect, it } from "vitest";
import {
  EMPTY_QUEUE,
  clearUpNext,
  cycleRepeat,
  enqueue,
  enqueueNext,
  nowPlayingOf,
  savePathOf,
  setSongSave,
  addSongs,
  buildQueue,
  createPlaylist,
  defaultPlaylistName,
  deletePlaylist,
  moveSong,
  nextOf,
  parsePlaylists,
  playableSongIds,
  playlistCover,
  previousOf,
  removeSong,
  renamePlaylist,
  setShuffle,
  startQueue,
  type Playlist,
} from "./playlists";

const list = (...songIds: string[]): Playlist => ({ id: "p1", name: "Mix", songIds, shuffle: false });
const never = () => 0;

describe("parsePlaylists", () => {
  it("rejects anything that is not a list", () => {
    expect(parsePlaylists(undefined)).toBeUndefined();
    expect(parsePlaylists({})).toBeUndefined();
    expect(parsePlaylists("x")).toBeUndefined();
  });

  it("reads a well formed list", () => {
    expect(parsePlaylists([{ id: "a", name: "A", songIds: ["s1", "s2"], shuffle: true }])).toEqual([
      { id: "a", name: "A", songIds: ["s1", "s2"], shuffle: true },
    ]);
  });

  it("skips entries with a missing id, a non-string name or a bad song list", () => {
    const raw = [
      { name: "no id", songIds: [] },
      { id: "b", name: 3, songIds: [] },
      { id: "c", name: "C", songIds: [1] },
      null,
      "x",
      { id: "d", name: "D", songIds: [] },
    ];
    expect(parsePlaylists(raw)?.map((p) => p.id)).toEqual(["d"]);
  });

  it("drops duplicate song ids and duplicate playlist ids, keeping the first", () => {
    const raw = [
      { id: "a", name: "A", songIds: ["s1", "s1", "s2"] },
      { id: "a", name: "Again", songIds: [] },
    ];
    expect(parsePlaylists(raw)).toEqual([{ id: "a", name: "A", songIds: ["s1", "s2"], shuffle: false }]);
  });

  it("treats a missing or non-boolean shuffle as off", () => {
    expect(parsePlaylists([{ id: "a", name: "A", songIds: [], shuffle: "yes" }])?.[0].shuffle).toBe(false);
  });

  it("trims names and falls back to the default for a blank one", () => {
    expect(parsePlaylists([{ id: "a", name: "  Chill  ", songIds: [] }])?.[0].name).toBe("Chill");
    expect(parsePlaylists([{ id: "a", name: "   ", songIds: [] }])?.[0].name).toBe(defaultPlaylistName([]));
  });
});

describe("defaultPlaylistName", () => {
  it("is New playlist, then numbered, skipping names in use (ignoring case)", () => {
    expect(defaultPlaylistName([])).toBe("New playlist");
    expect(defaultPlaylistName([list()].map((p) => ({ ...p, name: "New playlist" })))).toBe("New playlist 2");
    const taken = ["new playlist", "New playlist 2"].map((name, i) => ({ ...list(), id: `p${i}`, name }));
    expect(defaultPlaylistName(taken)).toBe("New playlist 3");
  });
});

describe("createPlaylist", () => {
  it("appends an empty playlist with the given id and a default name", () => {
    const next = createPlaylist([], "x");
    expect(next).toEqual([{ id: "x", name: "New playlist", songIds: [], shuffle: false }]);
  });

  it("uses a given name, trimmed, and a default when it is blank", () => {
    expect(createPlaylist([], "x", "  Jazz ")[0].name).toBe("Jazz");
    expect(createPlaylist([], "x", "  ")[0].name).toBe("New playlist");
  });

  it("can start with songs, without repeats", () => {
    expect(createPlaylist([], "x", "Jazz", ["a", "b", "a"])[0].songIds).toEqual(["a", "b"]);
  });

  it("never reuses an id that exists", () => {
    const existing = [list()];
    expect(createPlaylist(existing, "p1")).toBe(existing);
  });
});

describe("renamePlaylist", () => {
  it("renames, trimmed", () => {
    expect(renamePlaylist([list()], "p1", "  Night ")[0].name).toBe("Night");
  });

  it("ignores a blank name and an unknown id", () => {
    const base = [list()];
    expect(renamePlaylist(base, "p1", "  ")).toBe(base);
    expect(renamePlaylist(base, "zz", "Night")).toBe(base);
  });
});

describe("deletePlaylist", () => {
  it("removes only that playlist", () => {
    const base = [list(), { ...list(), id: "p2" }];
    expect(deletePlaylist(base, "p1").map((p) => p.id)).toEqual(["p2"]);
  });

  it("is a no-op for an unknown id", () => {
    const base = [list()];
    expect(deletePlaylist(base, "zz")).toBe(base);
  });
});

describe("addSongs", () => {
  it("appends new songs in order and skips ones already in", () => {
    expect(addSongs([list("a")], "p1", ["b", "a", "c", "b"])[0].songIds).toEqual(["a", "b", "c"]);
  });

  it("returns the same list when nothing is new or the id is unknown", () => {
    const base = [list("a")];
    expect(addSongs(base, "p1", ["a"])).toBe(base);
    expect(addSongs(base, "zz", ["b"])).toBe(base);
    expect(addSongs(base, "p1", [])).toBe(base);
  });
});

describe("removeSong", () => {
  it("removes the song from that playlist only", () => {
    const base = [list("a", "b"), { ...list("a", "b"), id: "p2" }];
    const next = removeSong(base, "p1", "a");
    expect(next[0].songIds).toEqual(["b"]);
    expect(next[1].songIds).toEqual(["a", "b"]);
  });

  it("is a no-op when the song is not in it", () => {
    const base = [list("a")];
    expect(removeSong(base, "p1", "zz")).toBe(base);
  });
});

describe("moveSong", () => {
  it("moves a song to a new position", () => {
    expect(moveSong([list("a", "b", "c")], "p1", 0, 2)[0].songIds).toEqual(["b", "c", "a"]);
    expect(moveSong([list("a", "b", "c")], "p1", 2, 0)[0].songIds).toEqual(["c", "a", "b"]);
  });

  it("ignores out of range moves and unknown ids", () => {
    const base = [list("a", "b")];
    expect(moveSong(base, "p1", 0, 2)[0].songIds).toEqual(["a", "b"]);
    expect(moveSong(base, "p1", -1, 0)[0].songIds).toEqual(["a", "b"]);
    expect(moveSong(base, "zz", 0, 1)).toBe(base);
  });
});

describe("setShuffle", () => {
  it("turns shuffle on and off for one playlist", () => {
    const on = setShuffle([list()], "p1", true);
    expect(on[0].shuffle).toBe(true);
    expect(setShuffle(on, "p1", false)[0].shuffle).toBe(false);
  });

  it("is a no-op for an unknown id or an unchanged value", () => {
    const base = [list()];
    expect(setShuffle(base, "zz", true)).toBe(base);
    expect(setShuffle(base, "p1", false)).toBe(base);
  });
});

describe("playableSongIds", () => {
  it("keeps order and drops songs that are no longer in the library", () => {
    expect(playableSongIds(list("a", "gone", "b"), new Set(["a", "b"]))).toEqual(["a", "b"]);
  });
});

describe("buildQueue", () => {
  it("keeps the order when not shuffling", () => {
    expect(buildQueue(["a", "b", "c"], false, never)).toEqual(["a", "b", "c"]);
  });

  it("shuffles into a permutation without touching the input", () => {
    const input = ["a", "b", "c", "d"];
    const out = buildQueue(input, true, () => 0.5);
    expect([...out].sort()).toEqual(input);
    expect(input).toEqual(["a", "b", "c", "d"]);
  });

  it("is empty for an empty list", () => {
    expect(buildQueue([], true, never)).toEqual([]);
  });
});

describe("startQueue", () => {
  it("starts at the first song of the order", () => {
    expect(startQueue("p1", ["a", "b"], false, never)).toEqual({ playlistId: "p1", order: ["a", "b"], index: 0 });
  });

  it("when asked to begin at a song, shuffling puts it first", () => {
    const queue = startQueue("p1", ["a", "b", "c"], true, () => 0.99, "b");
    expect(queue.order[0]).toBe("b");
    expect([...queue.order].sort()).toEqual(["a", "b", "c"]);
  });

  it("when not shuffling, begins at that song's position and keeps the rest in order", () => {
    const queue = startQueue("p1", ["a", "b", "c"], false, never, "b");
    expect(queue.order).toEqual(["a", "b", "c"]);
    expect(queue.index).toBe(1);
  });

  it("ignores a start song that is not in the list", () => {
    expect(startQueue("p1", ["a", "b"], false, never, "zz").index).toBe(0);
  });

  it("an empty list gives the empty queue", () => {
    expect(startQueue("p1", [], false, never)).toEqual(EMPTY_QUEUE);
  });
});

describe("nextOf and previousOf", () => {
  const queue = { playlistId: "p1", order: ["a", "b", "c"], index: 1 };

  it("step through the order", () => {
    expect(nextOf(queue, "off")).toMatchObject({ ...queue, index: 2 });
    expect(previousOf(queue)).toEqual({ ...queue, index: 0 });
  });

  it("nextOf is null after the last song and previousOf is null before the first", () => {
    expect(nextOf({ ...queue, index: 2 }, "off")).toBeNull();
    expect(previousOf({ ...queue, index: 0 })).toBeNull();
  });

  it("the empty queue has neither", () => {
    expect(nextOf(EMPTY_QUEUE, "off")).toBeNull();
    expect(previousOf(EMPTY_QUEUE)).toBeNull();
  });
});

describe("playlistCover", () => {
  it("is the picture of the first song that has one", () => {
    expect(playlistCover(list("a", "b", "c"), { b: "b.png", c: "c.png" })).toBe("b.png");
  });

  it("is null when no song has a picture or the playlist is empty", () => {
    expect(playlistCover(list("a"), {})).toBeNull();
    expect(playlistCover(list(), { a: "a.png" })).toBeNull();
  });
});

describe("playlist saves", () => {
  const withSave = (): Playlist => ({ ...list("a", "b"), savePaths: { a: "a.json" } });

  it("parsePlaylists keeps the save paths of songs in the list and drops the rest", () => {
    const raw = [{ id: "a", name: "A", songIds: ["s1"], shuffle: false, savePaths: { s1: "x.json", s2: "y.json", s3: 4 } }];
    expect(parsePlaylists(raw)?.[0].savePaths).toEqual({ s1: "x.json" });
  });

  it("parsePlaylists leaves old playlists without any save paths", () => {
    expect(parsePlaylists([{ id: "a", name: "A", songIds: ["s1"], shuffle: false }])?.[0]).not.toHaveProperty("savePaths");
    expect(parsePlaylists([{ id: "a", name: "A", songIds: ["s1"], shuffle: false, savePaths: [] }])?.[0]).not.toHaveProperty("savePaths");
  });

  it("setSongSave stores, replaces and clears the save of a song", () => {
    const stored = setSongSave([list("a")], "p1", "a", "x.json");
    expect(stored[0].savePaths).toEqual({ a: "x.json" });
    expect(setSongSave(stored, "p1", "a", "y.json")[0].savePaths).toEqual({ a: "y.json" });
    expect(setSongSave(stored, "p1", "a", null)[0]).not.toHaveProperty("savePaths");
  });

  it("setSongSave returns the same array when nothing changes", () => {
    const base = [withSave()];
    expect(setSongSave(base, "p1", "a", "a.json")).toBe(base);
    expect(setSongSave(base, "p1", "b", null)).toBe(base);
    expect(setSongSave(base, "zz", "a", "x.json")).toBe(base);
    expect(setSongSave(base, "p1", "gone", "x.json")).toBe(base);
  });

  it("removeSong forgets that song's save", () => {
    expect(removeSong([withSave()], "p1", "a")[0]).not.toHaveProperty("savePaths");
    const two: Playlist = { ...list("a", "b"), savePaths: { a: "a.json", b: "b.json" } };
    expect(removeSong([two], "p1", "a")[0].savePaths).toEqual({ b: "b.json" });
  });

  it("savePathOf reads the save of a song, or null", () => {
    expect(savePathOf(withSave(), "a")).toBe("a.json");
    expect(savePathOf(withSave(), "b")).toBeNull();
    expect(savePathOf(list("a"), "a")).toBeNull();
  });
});

describe("queue repeat and play next", () => {
  const queue = { playlistId: "p1", order: ["a", "b", "c"], index: 1 };
  const last = { ...queue, index: 2 };

  it("nowPlayingOf is the order song, or the queued song that is playing, or null", () => {
    expect(nowPlayingOf(queue)).toBe("b");
    expect(nowPlayingOf({ ...queue, playing: "z" })).toBe("z");
    expect(nowPlayingOf(EMPTY_QUEUE)).toBeNull();
  });

  it("enqueue adds to the end, enqueueNext to the front", () => {
    const one = enqueue(queue, "x");
    const two = enqueue(one, "y");
    expect(two.upNext).toEqual(["x", "y"]);
    expect(enqueueNext(two, "n").upNext).toEqual(["n", "x", "y"]);
  });

  it("enqueue ignores the empty queue", () => {
    expect(enqueue(EMPTY_QUEUE, "x")).toBe(EMPTY_QUEUE);
    expect(enqueueNext(EMPTY_QUEUE, "x")).toBe(EMPTY_QUEUE);
  });

  it("clearUpNext empties the queue and returns the same object when it is already empty", () => {
    expect(clearUpNext(enqueue(queue, "x")).upNext).toEqual([]);
    expect(clearUpNext(queue)).toBe(queue);
  });

  it("next plays the queued songs before the order and keeps the order position", () => {
    const queued = enqueue(enqueue(queue, "x"), "y");
    const first = nextOf(queued, "off")!;
    expect(first).toMatchObject({ playing: "x", upNext: ["y"], index: 1 });
    const second = nextOf(first, "off")!;
    expect(second).toMatchObject({ playing: "y", upNext: [], index: 1 });
    expect(nextOf(second, "off")).toMatchObject({ playing: null, index: 2 });
  });

  it("with repeat off the end of the order stops", () => {
    expect(nextOf(last, "off")).toBeNull();
  });

  it("with repeat all the end of the order wraps to the first song", () => {
    expect(nextOf(last, "all")).toMatchObject({ index: 0, playing: null });
  });

  it("with repeat one a finished song replays but a manual next moves on", () => {
    expect(nextOf(queue, "one", true)).toEqual(queue);
    expect(nextOf(queue, "one")).toMatchObject({ index: 2 });
    expect(nextOf(last, "one")).toBeNull();
  });

  it("repeat one replays a queued song that finished", () => {
    const playing = { ...queue, playing: "x", upNext: ["y"] };
    expect(nextOf(playing, "one", true)).toEqual(playing);
  });

  it("previous from a queued song returns to the order song", () => {
    expect(previousOf({ ...queue, playing: "x" })).toEqual({ ...queue, playing: null });
  });

  it("nextOf of the empty queue is null for every repeat mode", () => {
    expect(nextOf(EMPTY_QUEUE, "all")).toBeNull();
    expect(nextOf(EMPTY_QUEUE, "one", true)).toBeNull();
  });

  it("cycleRepeat goes off, all, one, off", () => {
    expect(cycleRepeat("off")).toBe("all");
    expect(cycleRepeat("all")).toBe("one");
    expect(cycleRepeat("one")).toBe("off");
  });
});
