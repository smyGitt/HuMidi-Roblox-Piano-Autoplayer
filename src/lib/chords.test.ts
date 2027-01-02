import { describe, expect, it } from "vitest";
import { describeChord } from "./chords";

describe("describeChord", () => {
  it("names notes, intervals and chords", () => {
    expect(describeChord([])).toBe("");
    expect(describeChord([60])).toBe("C");
    expect(describeChord([60, 71])).toBe("C – B · major 7th");
    expect(describeChord([69, 73, 76])).toBe("A");
    expect(describeChord([57, 60, 64])).toBe("Am");
    expect(describeChord([55, 59, 62, 65])).toBe("G7");
  });

  it("reads the bass: inversions get a slash, and it picks the root of ambiguous sets", () => {
    expect(describeChord([64, 67, 72])).toBe("C/E");
    expect(describeChord([60, 64, 67, 69])).toBe("C6");
    expect(describeChord([57, 60, 64, 67])).toBe("Am7");
  });

  it("lists the notes of a set it does not know", () => {
    expect(describeChord([60, 61, 62])).toBe("C C# D");
  });
});
