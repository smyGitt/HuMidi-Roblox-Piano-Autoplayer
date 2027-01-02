import { describe, expect, it } from "vitest";
import { placeBeside, pointAnchor } from "./Menu";

const view = { width: 800, height: 600 };
const size = { width: 200, height: 150 };

describe("placeBeside", () => {
  it("opens below and to the right when there is room", () => {
    expect(placeBeside(pointAnchor(100, 100), size, view)).toEqual({ left: 100, top: 104 });
  });

  it("flips at the bottom right corner", () => {
    expect(placeBeside(pointAnchor(780, 580), size, view)).toEqual({ left: 580, top: 426 });
  });

  it("puts a submenu on the left when the right is full", () => {
    const row = { left: 560, right: 760, top: 100, bottom: 130 };
    expect(placeBeside(row, size, view, true)).toEqual({ left: 356, top: 100 });
  });
});
