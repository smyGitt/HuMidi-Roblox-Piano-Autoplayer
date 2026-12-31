import { describe, expect, it } from "vitest";
import { gridCapacity, paginate } from "./pagination";

const ITEMS = ["a", "b", "c", "d", "e"];

describe("gridCapacity", () => {
  it("multiplies the columns by the whole rows that fit", () => {
    expect(gridCapacity({ columns: 3, height: 320, itemHeight: 100, gap: 10 })).toBe(9);
  });

  it("counts a row that fits exactly and drops one that is a pixel short", () => {
    expect(gridCapacity({ columns: 2, height: 210, itemHeight: 100, gap: 10 })).toBe(4);
    expect(gridCapacity({ columns: 2, height: 209, itemHeight: 100, gap: 10 })).toBe(2);
  });

  it("keeps one row when not even one fits", () => {
    expect(gridCapacity({ columns: 4, height: 50, itemHeight: 100, gap: 10 })).toBe(4);
  });

  it("is unknown before anything has a size", () => {
    expect(gridCapacity({ columns: 3, height: 0, itemHeight: 100, gap: 10 })).toBeNull();
    expect(gridCapacity({ columns: 3, height: 300, itemHeight: 0, gap: 10 })).toBeNull();
    expect(gridCapacity({ columns: 0, height: 300, itemHeight: 100, gap: 10 })).toBeNull();
  });
});

describe("paginate", () => {
  it("keeps everything on one page while the capacity is unknown", () => {
    expect(paginate(ITEMS, null, 3)).toEqual({ page: 0, pageCount: 1, pageSize: 5, items: ITEMS });
  });

  it("cuts the page that holds the first wanted item", () => {
    expect(paginate(ITEMS, 2, 2)).toEqual({ page: 1, pageCount: 3, pageSize: 2, items: ["c", "d"] });
    expect(paginate(ITEMS, 2, 3)).toEqual({ page: 1, pageCount: 3, pageSize: 2, items: ["c", "d"] });
  });

  it("gives the last page what is left", () => {
    expect(paginate(ITEMS, 2, 4).items).toEqual(["e"]);
  });

  it("falls back to the last page when the items run out", () => {
    expect(paginate(ITEMS, 2, 40)).toMatchObject({ page: 2, items: ["e"] });
  });

  it("has one empty page for no items", () => {
    expect(paginate([], 4, 0)).toEqual({ page: 0, pageCount: 1, pageSize: 4, items: [] });
    expect(paginate([], null, 0)).toEqual({ page: 0, pageCount: 1, pageSize: 1, items: [] });
  });
});
