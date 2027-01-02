import { describe, expect, it } from "vitest";
import { initialPartRows, patchPartRow, selectionFromRows, type TrackRow } from "./partSelection";

const DRUM_CHANNEL = 9;

const TRACKS: TrackRow[] = [
  { index: 0, name: "Piano", instrument: "Grand", noteCount: 10, channel: 0 },
  { index: 1, name: "Drums", instrument: "Kit", noteCount: 5, channel: DRUM_CHANNEL },
  { index: 2, name: "Bass", instrument: "Bass", noteCount: 7, channel: 1 },
];

describe("part selection rows", () => {
  it("starts with every non-drum part included and Auto-Detect", () => {
    expect(initialPartRows(TRACKS)).toEqual({
      0: { included: true, role: "Auto-Detect" },
      1: { included: false, role: "Auto-Detect" },
      2: { included: true, role: "Auto-Detect" },
    });
  });

  it("patches one row and leaves the others and the original untouched", () => {
    const rows = initialPartRows(TRACKS);
    const next = patchPartRow(rows, 1, { included: true, role: "Left Hand" });
    expect(next[1]).toEqual({ included: true, role: "Left Hand" });
    expect(next[0]).toBe(rows[0]);
    expect(rows[1]).toEqual({ included: false, role: "Auto-Detect" });
  });

  it("selects the included parts in track order with their roles", () => {
    const rows = patchPartRow(patchPartRow(initialPartRows(TRACKS), 2, { role: "Right Hand" }), 0, { included: false });
    expect(selectionFromRows(TRACKS, rows)).toEqual([{ index: 2, role: "Right Hand" }]);
  });

  it("selects nothing when no part is included", () => {
    expect(selectionFromRows([], {})).toEqual([]);
  });
});
