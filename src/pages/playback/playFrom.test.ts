import { describe, expect, it } from "vitest";
import { chooseOnly, existingChecked, moveItem, parsePlayFromMap, toggleChecked } from "./playFrom";

describe("play from", () => {
  it("checking a save makes it the only one, and checking it again goes back to the MIDI", () => {
    const one = toggleChecked({ saves: [], shuffle: false }, "a");
    const two = toggleChecked(one, "b");
    expect(one.saves).toEqual(["a"]);
    expect(two.saves).toEqual(["b"]);
    expect(toggleChecked(two, "b").saves).toEqual([]);
  });

  it("checking a save replaces several older marked saves", () => {
    expect(toggleChecked({ saves: ["a", "b"], shuffle: false }, "c").saves).toEqual(["c"]);
    expect(toggleChecked({ saves: ["a", "b"], shuffle: false }, "a").saves).toEqual([]);
  });

  it("chooses one save, or the MIDI with null, and keeps the rest of the entry", () => {
    expect(chooseOnly({ saves: ["a", "b"], shuffle: true }, "c")).toEqual({ saves: ["c"], shuffle: true });
    expect(chooseOnly({ saves: ["a"], shuffle: false }, null)).toEqual({ saves: [], shuffle: false });
    expect(chooseOnly({ saves: [], shuffle: false }, "a").saves).toEqual(["a"]);
  });

  it("moves an item and keeps the others in order", () => {
    expect(moveItem(["a", "b", "c"], 2, 0)).toEqual(["c", "a", "b"]);
    expect(moveItem(["a", "b", "c"], 0, 1)).toEqual(["b", "a", "c"]);
    expect(moveItem(["a", "b"], 0, 5)).toEqual(["a", "b"]);
  });

  it("ignores saves that no longer exist", () => {
    expect(existingChecked({ saves: ["a", "gone", "b"], shuffle: false }, ["b", "a"])).toEqual(["a", "b"]);
  });

  it("parses a saved map and drops bad entries", () => {
    expect(parsePlayFromMap({ s1: { saves: ["a", "a", "b"], shuffle: true }, s2: { saves: [1] }, s3: 5 })).toEqual({
      s1: { saves: ["a", "b"], shuffle: true },
    });
    expect(parsePlayFromMap([])).toBeUndefined();
  });
});
