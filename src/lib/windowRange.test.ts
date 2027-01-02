import { describe, expect, it } from "vitest";
import { windowRange } from "./windowRange";

const base = { scrollTop: 0, viewport: 200, pitch: 100, count: 50, overscan: 2, unmeasuredRows: 10 };

describe("windowRange", () => {
  it("at the top shows the visible rows plus the overscan below, with nothing before", () => {
    expect(windowRange(base)).toEqual({ start: 0, end: 4, before: 0, after: 46 * 100 });
  });

  it("scrolled into the middle adds overscan on both sides and spaces out the rest", () => {
    expect(windowRange({ ...base, scrollTop: 1000 })).toEqual({ start: 8, end: 14, before: 800, after: 36 * 100 });
  });

  it("counts a partly visible row at either edge as visible", () => {
    expect(windowRange({ ...base, scrollTop: 150 }).start).toBe(0);
    expect(windowRange({ ...base, scrollTop: 150 }).end).toBe(6);
  });

  it("at the very bottom ends exactly at the last row with nothing after", () => {
    expect(windowRange({ ...base, scrollTop: 4800 })).toEqual({ start: 46, end: 50, before: 4600, after: 0 });
  });

  it("clamps a scroll position past the end", () => {
    expect(windowRange({ ...base, scrollTop: 999999 }).end).toBe(50);
  });

  it("clamps a negative scroll position", () => {
    expect(windowRange({ ...base, scrollTop: -40 }).start).toBe(0);
  });

  it("shows everything when there are fewer rows than the window", () => {
    expect(windowRange({ ...base, count: 3 })).toEqual({ start: 0, end: 3, before: 0, after: 0 });
  });

  it("shows nothing for an empty list", () => {
    expect(windowRange({ ...base, count: 0 })).toEqual({ start: 0, end: 0, before: 0, after: 0 });
  });

  it("before measuring, shows the first rows only, without spacing", () => {
    expect(windowRange({ ...base, pitch: 0 })).toEqual({ start: 0, end: 10, before: 0, after: 0 });
    expect(windowRange({ ...base, viewport: 0 })).toEqual({ start: 0, end: 10, before: 0, after: 0 });
  });

  it("before measuring, never shows more rows than exist", () => {
    expect(windowRange({ ...base, pitch: 0, count: 4 }).end).toBe(4);
  });
});
