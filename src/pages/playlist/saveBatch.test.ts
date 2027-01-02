import { describe, expect, it } from "vitest";
import {
  cancelJob,
  currentSongOf,
  finishSong,
  firstMidiSong,
  isDone,
  playAfterOf,
  progressText,
  selectionFor,
  startJob,
  withTemplate,
} from "./saveBatch";

const names = { a: "Alpha", b: "Beta", c: "Gamma" };
const job = (overrides = {}) =>
  startJob({ playlistId: "p", songIds: ["a", "b", "c"], names, interactiveId: null, playAfter: null, ...overrides });

describe("startJob", () => {
  it("puts the interactive song first and keeps the rest in playlist order", () => {
    expect(job({ interactiveId: "b" }).order).toEqual(["b", "a", "c"]);
  });

  it("keeps the playlist order when there is no interactive song", () => {
    expect(job().order).toEqual(["a", "b", "c"]);
  });

  it("ignores an interactive id that is not in the list", () => {
    expect(job({ interactiveId: "zz" }).order).toEqual(["a", "b", "c"]);
  });
});

describe("currentSongOf and finishSong", () => {
  it("walks the songs one at a time and is done after the last", () => {
    let j = job();
    expect(currentSongOf(j)).toBe("a");
    j = finishSong(j, true);
    expect(currentSongOf(j)).toBe("b");
    j = finishSong(finishSong(j, true), true);
    expect(currentSongOf(j)).toBeNull();
    expect(isDone(j)).toBe(true);
  });

  it("records a failed song and carries on with the next", () => {
    const j = finishSong(job(), false);
    expect(j.failed).toEqual(["a"]);
    expect(currentSongOf(j)).toBe("b");
  });

  it("is done at once for an empty list", () => {
    expect(isDone(job({ songIds: [] }))).toBe(true);
  });

  it("stops after the current song once cancelled", () => {
    const j = finishSong(cancelJob(job()), true);
    expect(isDone(j)).toBe(true);
    expect(currentSongOf(j)).toBeNull();
  });

  it("keeps the current song running until it finishes when cancelled", () => {
    expect(currentSongOf(cancelJob(job()))).toBe("a");
  });
});

describe("progressText", () => {
  it("names the song and counts from one", () => {
    expect(progressText(finishSong(job(), true))).toBe("Generating saves 2 of 3: Beta");
  });

  it("falls back to a generic name for an unknown song", () => {
    expect(progressText(job({ names: {} }))).toBe("Generating saves 1 of 3: this song");
  });
});

describe("playAfterOf", () => {
  const playAfter = { songIds: ["a", "b", "c"], startSongId: "b" };

  it("is null when nothing should play afterwards", () => {
    expect(playAfterOf(job())).toBeNull();
  });

  it("drops the songs that failed and keeps the requested start song", () => {
    const j = finishSong(job({ playAfter }), false);
    expect(playAfterOf(j)).toEqual({ songIds: ["b", "c"], startSongId: "b" });
  });

  it("forgets the start song when it failed", () => {
    let j = job({ playAfter: { songIds: ["a", "b"], startSongId: "a" } });
    j = finishSong(j, false);
    expect(playAfterOf(j)).toEqual({ songIds: ["b"], startSongId: null });
  });

  it("is null when every song failed", () => {
    const j = finishSong(job({ songIds: ["a"], playAfter: { songIds: ["a"], startSongId: null } }), false);
    expect(playAfterOf(j)).toBeNull();
  });

  it("is null after a cancel", () => {
    expect(playAfterOf(cancelJob(job({ playAfter })))).toBeNull();
  });
});

describe("firstMidiSong", () => {
  it("picks the first song that is not a text sheet", () => {
    const kinds: Record<string, "midi" | "text_sheet" | undefined> = { a: "text_sheet", b: "midi", c: "midi" };
    expect(firstMidiSong(["a", "b", "c"], (id) => kinds[id])).toBe("b");
  });

  it("is null when there is only sheets or unknown songs", () => {
    expect(firstMidiSong(["a", "z"], (id) => (id === "a" ? "text_sheet" : undefined))).toBeNull();
  });
});

describe("selectionFor", () => {
  const tracks = [
    { index: 0, is_drum: false },
    { index: 1, is_drum: false },
    { index: 2, is_drum: true },
  ];

  it("reuses the roles chosen for the first song by track index", () => {
    const template = [
      { index: 0, role: "Right Hand" as const },
      { index: 1, role: "Left Hand" as const },
    ];
    expect(selectionFor(tracks, template)).toEqual(template);
  });

  it("drops template tracks the song does not have", () => {
    expect(selectionFor(tracks.slice(0, 2), [{ index: 0, role: "Right Hand" }, { index: 7, role: "Left Hand" }])).toEqual([
      { index: 0, role: "Right Hand" },
    ]);
  });

  it("falls back to every non-drum track on auto-detect when no template track fits", () => {
    expect(selectionFor(tracks, [{ index: 9, role: "Right Hand" }])).toEqual([
      { index: 0, role: "Auto-Detect" },
      { index: 1, role: "Auto-Detect" },
    ]);
  });

  it("falls back the same way with no template", () => {
    expect(selectionFor(tracks, null)).toEqual([
      { index: 0, role: "Auto-Detect" },
      { index: 1, role: "Auto-Detect" },
    ]);
  });

  it("is empty when the song has only drum tracks", () => {
    expect(selectionFor([{ index: 0, is_drum: true }], null)).toEqual([]);
  });
});

describe("withTemplate", () => {
  it("stores the chosen selection", () => {
    expect(withTemplate(job(), [{ index: 0, role: "Left Hand" }]).template).toEqual([{ index: 0, role: "Left Hand" }]);
  });
});
