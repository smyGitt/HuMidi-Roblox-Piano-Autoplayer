import { describe, expect, it } from "vitest";
import { closeTopDrawer, drawerDepth, raiseDrawer, toggleDrawer } from "./drawerStack";

describe("toggleDrawer", () => {
  it("opens a closed drawer on top of the stack", () => {
    expect(toggleDrawer([], "playback")).toEqual(["playback"]);
    expect(toggleDrawer(["playback"], "humanize")).toEqual(["playback", "humanize"]);
  });

  it("closes an open drawer wherever it is in the stack", () => {
    expect(toggleDrawer(["playback", "humanize"], "playback")).toEqual(["humanize"]);
    expect(toggleDrawer(["playback", "humanize"], "humanize")).toEqual(["playback"]);
  });

  it("does not change the stack it was given", () => {
    const stack = ["playback"] as const;
    toggleDrawer(stack, "humanize");
    expect(stack).toEqual(["playback"]);
  });
});

describe("raiseDrawer", () => {
  it("moves an open drawer to the top", () => {
    expect(raiseDrawer(["playback", "humanize"], "playback")).toEqual(["humanize", "playback"]);
  });

  it("leaves the stack alone when the drawer is already on top or not open", () => {
    expect(raiseDrawer(["playback", "humanize"], "humanize")).toEqual(["playback", "humanize"]);
    expect(raiseDrawer(["playback"], "humanize")).toEqual(["playback"]);
  });
});

describe("closeTopDrawer", () => {
  it("closes only the topmost drawer", () => {
    expect(closeTopDrawer(["playback", "humanize"])).toEqual(["playback"]);
    expect(closeTopDrawer(["playback"])).toEqual([]);
  });

  it("does nothing on an empty stack", () => {
    expect(closeTopDrawer([])).toEqual([]);
  });
});

describe("drawerDepth", () => {
  it("is 0 for the top drawer, 1 for the one behind it and -1 for a closed drawer", () => {
    expect(drawerDepth(["playback", "humanize"], "humanize")).toBe(0);
    expect(drawerDepth(["playback", "humanize"], "playback")).toBe(1);
    expect(drawerDepth(["playback"], "humanize")).toBe(-1);
  });
});
