import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AddSongsDialog } from "./AddSongsDialog";
import type { LibrarySong } from "../lib/useLibrarySongs";

const songs: LibrarySong[] = [
  { songId: "a", name: "Alpha", playable: true },
  { songId: "b", name: "Beta", playable: true },
  { songId: "c", name: "Gamma", playable: false },
];

function open(alreadyIn: string[] = [], list = songs) {
  const onAdd = vi.fn();
  const onClose = vi.fn();
  render(<AddSongsDialog songs={list} alreadyIn={alreadyIn} onAdd={onAdd} onClose={onClose} />);
  return { onAdd, onClose };
}

describe("AddSongsDialog", () => {
  it("lists the songs that are not in the playlist yet", () => {
    open(["b"]);
    expect(screen.getByLabelText("Alpha")).toBeInTheDocument();
    expect(screen.queryByLabelText("Beta")).toBeNull();
    expect(screen.getByLabelText("Gamma")).toBeInTheDocument();
  });

  it("narrows the list with the search, ignoring case", () => {
    open();
    fireEvent.change(screen.getByLabelText("Search songs to add"), { target: { value: "ALP" } });
    expect(screen.getByLabelText("Alpha")).toBeInTheDocument();
    expect(screen.queryByLabelText("Beta")).toBeNull();
  });

  it("says so when the search matches nothing", () => {
    open();
    fireEvent.change(screen.getByLabelText("Search songs to add"), { target: { value: "zzz" } });
    expect(screen.getByText("No songs match your search.")).toBeInTheDocument();
  });

  it("says so when every song is already in", () => {
    open(["a", "b", "c"]);
    expect(screen.getByText("Every song in your library is already in this playlist.")).toBeInTheDocument();
    expect(screen.queryByText("No songs match your search.")).toBeNull();
  });

  it("says so for an empty library", () => {
    open([], []);
    expect(screen.getByText("Every song in your library is already in this playlist.")).toBeInTheDocument();
  });

  it("Add is off until something is picked, then counts the picks", () => {
    open();
    expect(screen.getByRole("button", { name: "Add" })).toBeDisabled();
    fireEvent.click(screen.getByLabelText("Alpha"));
    fireEvent.click(screen.getByLabelText("Beta"));
    expect(screen.getByRole("button", { name: "Add 2" })).toBeEnabled();
  });

  it("unticking a song takes it back out", () => {
    open();
    fireEvent.click(screen.getByLabelText("Alpha"));
    fireEvent.click(screen.getByLabelText("Alpha"));
    expect(screen.getByRole("button", { name: "Add" })).toBeDisabled();
  });

  it("adds the picked songs in the order they were ticked and closes", () => {
    const { onAdd, onClose } = open();
    fireEvent.click(screen.getByLabelText("Beta"));
    fireEvent.click(screen.getByLabelText("Alpha"));
    fireEvent.click(screen.getByRole("button", { name: "Add 2" }));
    expect(onAdd).toHaveBeenCalledWith(["b", "a"]);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("Cancel closes without adding", () => {
    const { onAdd, onClose } = open();
    fireEvent.click(screen.getByLabelText("Alpha"));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onAdd).not.toHaveBeenCalled();
  });
});
