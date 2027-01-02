import { describe, expect, it } from "vitest";
import { searchSongs } from "../components/SearchBox";
import { FAVORITES_ID, homeOf, stampDates, withFavorites, type Playlist } from "./playlist";

const list = (id: string, files: string[], more: Partial<Playlist> = {}): Playlist => ({ id, name: id, files, ...more });

describe("favorites", () => {
  it("always leads the list, once", () => {
    const made = withFavorites([list("a", [])]);
    expect(made.map((p) => p.id)).toEqual([FAVORITES_ID, "a"]);
    expect(withFavorites(made).map((p) => p.id)).toEqual([FAVORITES_ID, "a"]);
  });
});

describe("stampDates", () => {
  it("dates a new playlist and its songs", () => {
    const [made] = stampDates([], [list("a", ["x.mid"])], 5);
    expect(made.created).toBe(5);
    expect(made.added).toEqual({ "x.mid": 5 });
  });

  it("keeps a song's first date when it moves, and leaves old undated songs undated", () => {
    const before = [list("a", ["x.mid", "old.mid"], { added: { "x.mid": 1 } }), list("b", [])];
    const [, b] = stampDates(before, [before[0], list("b", ["x.mid", "old.mid"])], 9);
    expect(b.added).toEqual({ "x.mid": 1 });
  });
});

describe("searchSongs", () => {
  const lists = [list(FAVORITES_ID, ["/m/Aria.mid"]), list("a", ["/m/Aria.mid", "/m/Bolero.mid"])];

  it("lists a song once, under its own playlist rather than favorites", () => {
    expect(searchSongs(lists, "ari").map((r) => [r.file, r.playlist.id])).toEqual([["/m/Aria.mid", "a"]]);
    expect(homeOf([lists[0]], "/m/Aria.mid")?.id).toBe(FAVORITES_ID);
  });

  it("finds nothing for an empty query", () => {
    expect(searchSongs(lists, "  ")).toEqual([]);
  });
});
