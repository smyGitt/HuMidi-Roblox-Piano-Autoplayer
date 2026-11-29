import { describe, expect, it } from "vitest";
import { MAX_TILT_DEGREES, pointerLight, pointerTilt } from "./pointerLight";

describe("pointerTilt", () => {
  it("is flat when the light is in the middle", () => {
    expect(pointerTilt({ x: 50, y: 50 })).toEqual({ x: 0, y: 0 });
  });

  it("leans the right edge away: the pointer on the right turns the tile about the vertical axis", () => {
    expect(pointerTilt({ x: 100, y: 50 })).toEqual({ x: 0, y: MAX_TILT_DEGREES });
    expect(pointerTilt({ x: 0, y: 50 })).toEqual({ x: 0, y: -MAX_TILT_DEGREES });
  });

  it("presses the bottom edge in: the pointer at the bottom turns the tile about the horizontal axis", () => {
    expect(pointerTilt({ x: 50, y: 100 })).toEqual({ x: -MAX_TILT_DEGREES, y: 0 });
    expect(pointerTilt({ x: 50, y: 0 })).toEqual({ x: MAX_TILT_DEGREES, y: 0 });
  });

  it("is proportional between the middle and the edge", () => {
    expect(pointerTilt({ x: 75, y: 25 })).toEqual({ x: MAX_TILT_DEGREES / 2, y: MAX_TILT_DEGREES / 2 });
  });
});

const rect = { left: 100, top: 50, width: 200, height: 100 };

describe("pointerLight", () => {
  it("is the middle when the pointer is at the center", () => {
    expect(pointerLight(rect, 200, 100)).toEqual({ x: 50, y: 50 });
  });

  it("is the top left corner at the rect's origin", () => {
    expect(pointerLight(rect, 100, 50)).toEqual({ x: 0, y: 0 });
  });

  it("is the bottom right corner at the far corner", () => {
    expect(pointerLight(rect, 300, 150)).toEqual({ x: 100, y: 100 });
  });

  it("follows each axis on its own scale", () => {
    expect(pointerLight(rect, 150, 125)).toEqual({ x: 25, y: 75 });
  });

  it("stays inside the rect when the pointer is outside it", () => {
    expect(pointerLight(rect, 0, 1000)).toEqual({ x: 0, y: 100 });
    expect(pointerLight(rect, 1000, 0)).toEqual({ x: 100, y: 0 });
  });

  it("is the middle for a rect with no size", () => {
    expect(pointerLight({ left: 0, top: 0, width: 0, height: 0 }, 5, 5)).toEqual({ x: 50, y: 50 });
  });
});
