import { describe, expect, it } from "vitest";
import { existingChecked, moveItem, parsePlayFromMap, pickPlayFrom, toggleChecked } from "./playFrom";

describe("play from", () => {
  it("appends a checked save at the bottom and removes it when unchecked", () => {
    const one = toggleChecked({ saves: [], shuffle: false }, "a");
    const two = toggleChecked(one, "b");
    expect(two.saves).toEqual(["a", "b"]);
    expect(toggleChecked(two, "a").saves).toEqual(["b"]);
  });

  it("moves an item and keeps the others in order", () => {
    expect(moveItem(["a", "b", "c"], 2, 0)).toEqual(["c", "a", "b"]);
    expect(moveItem(["a", "b", "c"], 0, 1)).toEqual(["b", "a", "c"]);
    expect(moveItem(["a", "b"], 0, 5)).toEqual(["a", "b"]);
  });

  it("ignores saves that no longer exist", () => {
    expect(existingChecked({ saves: ["a", "gone", "b"], shuffle: false }, ["b", "a"])).toEqual(["a", "b"]);
  });

  it("loads nothing when nothing is checked, the top one without shuffle", () => {
    expect(pickPlayFrom([], true, null)).toBeNull();
    expect(pickPlayFrom(["a", "b"], false, "a")).toBe("a");
  });

  it("shuffles without repeating the last pick when there is a choice", () => {
    for (const value of [0, 0.4, 0.99]) expect(pickPlayFrom(["a", "b", "c"], true, "b", () => value)).not.toBe("b");
    expect(pickPlayFrom(["a"], true, "a")).toBe("a");
  });

  it("parses a saved map and drops bad entries", () => {
    expect(parsePlayFromMap({ s1: { saves: ["a", "a", "b"], shuffle: true }, s2: { saves: [1] }, s3: 5 })).toEqual({
      s1: { saves: ["a", "b"], shuffle: true },
    });
    expect(parsePlayFromMap([])).toBeUndefined();
  });
});
