import { describe, expect, it } from "vitest";
import { pageTransition } from "./pageTransition";

describe("pageTransition", () => {
  it("slides in from the right when leaving Home for another page", () => {
    expect(pageTransition("home", "settings")).toBe("forward");
    expect(pageTransition("home", "playback")).toBe("forward");
  });

  it("slides in from the left when returning to Home", () => {
    expect(pageTransition("settings", "home")).toBe("back");
    expect(pageTransition("playback", "home")).toBe("back");
  });

  it("fades between two pages that are both away from Home", () => {
    expect(pageTransition("settings", "debug")).toBe("swap");
    expect(pageTransition("playback", "settings")).toBe("swap");
  });

  it("is none when the page does not change", () => {
    expect(pageTransition("home", "home")).toBe("none");
    expect(pageTransition("settings", "settings")).toBe("none");
  });
});
