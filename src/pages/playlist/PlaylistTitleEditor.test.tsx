import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { PlaylistTitleEditor } from "./PlaylistTitleEditor";

function open(name = "New playlist") {
  const onCommit = vi.fn();
  const onDone = vi.fn();
  const onStartEdit = vi.fn();
  render(<PlaylistTitleEditor name={name} editing onStartEdit={onStartEdit} onCommit={onCommit} onDone={onDone} />);
  return { onCommit, onDone, input: screen.getByLabelText("Playlist name") as HTMLInputElement };
}

describe("PlaylistTitleEditor", () => {
  it("starts focused with the whole name selected", () => {
    const { input } = open("New playlist");
    expect(document.activeElement).toBe(input);
    expect(input.selectionStart).toBe(0);
    expect(input.selectionEnd).toBe("New playlist".length);
  });

  it("Enter commits the trimmed name and finishes", () => {
    const { input, onCommit, onDone } = open();
    fireEvent.change(input, { target: { value: "  Night  " } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onCommit).toHaveBeenCalledWith("Night");
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it("leaving the field commits too", () => {
    const { input, onCommit, onDone } = open();
    fireEvent.change(input, { target: { value: "Day" } });
    fireEvent.blur(input);
    expect(onCommit).toHaveBeenCalledWith("Day");
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it("Escape keeps the old name, and the blur that follows does not commit", () => {
    const { input, onCommit, onDone } = open();
    fireEvent.change(input, { target: { value: "Day" } });
    fireEvent.keyDown(input, { key: "Escape" });
    fireEvent.blur(input);
    expect(onCommit).not.toHaveBeenCalled();
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it("a blank name keeps the old one", () => {
    const { input, onCommit, onDone } = open();
    fireEvent.change(input, { target: { value: "   " } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onCommit).not.toHaveBeenCalled();
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it("Enter then the blur it causes finishes only once", () => {
    const { input, onDone } = open();
    fireEvent.keyDown(input, { key: "Enter" });
    fireEvent.blur(input);
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it("other keys do nothing", () => {
    const { input, onCommit, onDone } = open();
    fireEvent.keyDown(input, { key: "a" });
    expect(onCommit).not.toHaveBeenCalled();
    expect(onDone).not.toHaveBeenCalled();
  });

  it("while not editing it is a button showing the name, and there is no field", () => {
    const onStartEdit = vi.fn();
    render(<PlaylistTitleEditor name="Mix" editing={false} onStartEdit={onStartEdit} onCommit={vi.fn()} onDone={vi.fn()} />);
    expect(screen.queryByLabelText("Playlist name")).toBeNull();
    const title = screen.getByRole("button", { name: "Mix" });
    expect(title).toHaveAttribute("title", "Click to rename");
    fireEvent.click(title);
    expect(onStartEdit).toHaveBeenCalledTimes(1);
  });
});
