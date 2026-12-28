import { describe, expect, it } from "vitest";
import { neighbour, parsePlaylists, playOrder, songName } from "./playlist";

describe("playlist order", () => {
  it("keeps list order without shuffle", () => {
    expect(playOrder(3, false, 2)).toEqual([0, 1, 2]);
  });

  it("shuffles every song once, starting with the chosen one", () => {
    const order = playOrder(5, true, 3, () => 0);
    expect(order[0]).toBe(3);
    expect([...order].sort()).toEqual([0, 1, 2, 3, 4]);
  });

  it("stops at the ends without loop and wraps with it", () => {
    expect(neighbour(3, 2, 1, "off")).toBeNull();
    expect(neighbour(3, 0, -1, "off")).toBeNull();
    expect(neighbour(3, 2, 1, "all")).toBe(0);
    expect(neighbour(3, 0, -1, "all")).toBe(2);
    expect(neighbour(3, 0, 1, "off")).toBe(1);
  });
});

describe("saved playlists", () => {
  it("drops entries that are not playlists", () => {
    const good = { id: "1", name: "A", files: ["/a.mid"] };
    expect(parsePlaylists([good, { id: 2 }, null])).toEqual([good]);
    expect(parsePlaylists("nope")).toBeUndefined();
  });

  it("names a song after its file", () => {
    expect(songName("/music/Starry Night.MID")).toBe("Starry Night");
  });
});
import { moveItem, mergeFolderFiles } from "./playlist";

describe("playlist order", () => {
  it("moves a song up or down and ignores out of range moves", () => {
    expect(moveItem(["a", "b", "c"], 0, 2)).toEqual(["b", "c", "a"]);
    expect(moveItem(["a", "b", "c"], 2, 0)).toEqual(["c", "a", "b"]);
    expect(moveItem(["a", "b"], 0, -1)).toEqual(["a", "b"]);
  });

  it("keeps the saved order when a folder is read again", () => {
    expect(mergeFolderFiles(["c", "a", "b"], ["a", "c", "d"])).toEqual(["c", "a", "d"]);
  });
});
