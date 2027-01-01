import { describe, expect, it } from "vitest";
import { PAGE_IDS } from "./pageIds";

describe("PAGE_IDS", () => {
  it("has no full Visualizer page, since the visualizer lives in the side panel", () => {
    expect(PAGE_IDS).not.toContain("visualizer");
  });

  it("keeps the pages the app still routes to", () => {
    expect([...PAGE_IDS]).toEqual(["home", "playback", "translator", "settings", "debug", "license"]);
  });
});
