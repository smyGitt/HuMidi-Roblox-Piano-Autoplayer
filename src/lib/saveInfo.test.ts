import { describe, expect, it } from "vitest";
import { buildSaveInfoSections } from "./saveInfo";

const extra = { saveName: "My save", hearted: true, pinned: false };

function rows(sections: ReturnType<typeof buildSaveInfoSections>, title: string) {
  return Object.fromEntries((sections.find((s) => s.title === title)?.rows ?? []).map((r) => [r.label, r.value]));
}

describe("buildSaveInfoSections", () => {
  const metadata = {
    source_midi_filename: "Etude.mid",
    compiled_pedal_count: 4,
    playback_settings: {
      tempo: 1.25,
      transpose: 2,
      countdown: true,
      vary_timing: true,
      timing_variance: 0.5,
      enable_mistakes: false,
      mistake_chance: 0.1,
      unknown_setting: 7,
    },
    track_details: [{ index: 0, name: "Piano", note_count: 10, role: "Right Hand", pitch_min: 40, pitch_max: 80 }],
    something_new: "x",
  };

  it("shows the save, song, playback and humanization values", () => {
    const sections = buildSaveInfoSections(metadata, extra);
    expect(rows(sections, "Save")).toMatchObject({ Name: "My save", "Original MIDI": "Etude.mid", Favourite: "Yes", Pinned: "No" });
    expect(rows(sections, "Song information")).toMatchObject({ Parts: "1", Notes: "10", "Pedal presses": "4" });
    expect(rows(sections, "Song information")["Part 1: Piano"]).toBe("10 notes, Right Hand, pitch 40-80");
    expect(rows(sections, "Playback settings")).toMatchObject({ Speed: "125%", Transpose: "2 semitones", Countdown: "On" });
    expect(rows(sections, "Humanization")).toMatchObject({ "Vary Timing": "0.5 variance", "Mistake Chance": "Off" });
  });

  it("keeps fields it has no label for under Other instead of dropping them", () => {
    const other = rows(buildSaveInfoSections(metadata, extra), "Other");
    expect(other).toMatchObject({ something_new: "x", unknown_setting: "7" });
  });

  it("leaves out sections and rows with nothing saved", () => {
    const sections = buildSaveInfoSections({}, extra);
    expect(sections.map((s) => s.title)).toEqual(["Save"]);
  });
});
