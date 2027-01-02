import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { GenerateSavesDialog } from "./GenerateSavesDialog";
import type { SaveCheckPrompt } from "../pages/playlist/usePlaylistPlayback";

const prompt = (overrides: Partial<SaveCheckPrompt> = {}): SaveCheckPrompt => ({
  playlistId: "p",
  missing: [
    { songId: "a", name: "Alpha" },
    { songId: "b", name: "Beta" },
  ],
  withSaves: [],
  allSongIds: ["a", "b"],
  startSongId: null,
  ...overrides,
});

function open(value: SaveCheckPrompt) {
  const handlers = { onSetUp: vi.fn(), onPlaySaved: vi.fn(), onCancel: vi.fn() };
  render(<GenerateSavesDialog prompt={value} {...handlers} />);
  return handlers;
}

describe("GenerateSavesDialog", () => {
  it("says how many songs have no save and lists them", () => {
    open(prompt());
    expect(
      screen.getByText("2 songs in this playlist have no save yet. Go through the playback setup once and it will be applied to all of them."),
    ).toBeTruthy();
    expect(screen.getByText("Alpha")).toBeTruthy();
    expect(screen.getByText("Beta")).toBeTruthy();
  });

  it("uses the singular for one song", () => {
    open(prompt({ missing: [{ songId: "a", name: "Alpha" }] }));
    expect(
      screen.getByText("1 song in this playlist has no save yet. Go through the playback setup once and it will be applied to it."),
    ).toBeTruthy();
  });

  it("Set up and Cancel call their handlers", () => {
    const h = open(prompt());
    fireEvent.click(screen.getByRole("button", { name: "Set up" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(h.onSetUp).toHaveBeenCalledTimes(1);
    expect(h.onCancel).toHaveBeenCalledTimes(1);
  });

  it("offers to play only the saved songs when some have saves", () => {
    const h = open(prompt({ withSaves: ["c"] }));
    fireEvent.click(screen.getByRole("button", { name: "Play only the songs that have saves" }));
    expect(h.onPlaySaved).toHaveBeenCalledTimes(1);
  });

  it("hides that offer when no song has a save", () => {
    open(prompt());
    expect(screen.queryByRole("button", { name: "Play only the songs that have saves" })).toBeNull();
  });
});
