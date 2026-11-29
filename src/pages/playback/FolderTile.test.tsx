import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { MAX_TILT_DEGREES } from "../../lib/pointerLight";
import { FolderTile } from "./FolderTile";

const RECT = { left: 0, top: 0, width: 200, height: 200, right: 200, bottom: 200, x: 0, y: 0, toJSON: () => ({}) };

function tile(props: Partial<Parameters<typeof FolderTile>[0]> = {}) {
  const onOpen = vi.fn();
  const view = render(<FolderTile name="Moonlight" count={3} thumbnail={null} onOpen={onOpen} {...props} />);
  const button = screen.getByRole("button", { name: /Moonlight/ });
  button.getBoundingClientRect = () => RECT;
  return { button, onOpen, ...view };
}

describe("FolderTile", () => {
  it("shows the song name and how many saves it holds", () => {
    tile();
    expect(screen.getByText("Moonlight")).toBeTruthy();
    expect(screen.getByText("3")).toBeTruthy();
  });

  it("says save, not saves, for a folder with one save", () => {
    tile({ count: 1 });
    expect(screen.getByRole("button", { name: "Moonlight, 1 save" })).toBeTruthy();
  });

  it("shows the thumbnail when there is one", () => {
    const { container } = tile({ thumbnail: "data:image/png;base64,AAA" });
    expect(container.querySelector("img")?.getAttribute("src")).toBe("data:image/png;base64,AAA");
    expect(container.querySelector(".folder-tile__placeholder")).toBeNull();
  });

  it("shows the music icon placeholder when there is no thumbnail", () => {
    const { container } = tile();
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector(".folder-tile__placeholder")).not.toBeNull();
  });

  it("falls back to the placeholder when the thumbnail fails to load", () => {
    const { container } = tile({ thumbnail: "data:image/png;base64,BROKEN" });
    fireEvent.error(container.querySelector("img")!);
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector(".folder-tile__placeholder")).not.toBeNull();
  });

  it("opens when clicked", () => {
    const { button, onOpen } = tile();
    fireEvent.click(button);
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it("moves the light to the pointer position over the tile", () => {
    const { button } = tile();
    fireEvent.pointerMove(button, { clientX: 50, clientY: 150 });
    expect(button.style.getPropertyValue("--light-x")).toBe("25%");
    expect(button.style.getPropertyValue("--light-y")).toBe("75%");
  });

  it("tilts the tile toward the pointer, within the limit", () => {
    const { button } = tile();
    fireEvent.pointerMove(button, { clientX: 200, clientY: 0 });
    expect(button.style.getPropertyValue("--tilt-x")).toBe(`${MAX_TILT_DEGREES}deg`);
    expect(button.style.getPropertyValue("--tilt-y")).toBe(`${MAX_TILT_DEGREES}deg`);
  });

  it("lies flat again when the pointer leaves", () => {
    const { button } = tile();
    fireEvent.pointerMove(button, { clientX: 200, clientY: 0 });
    fireEvent.pointerLeave(button);
    expect(button.style.getPropertyValue("--tilt-x")).toBe("0deg");
    expect(button.style.getPropertyValue("--tilt-y")).toBe("0deg");
  });

  it("puts the light back in the middle when the pointer leaves", () => {
    const { button } = tile();
    fireEvent.pointerMove(button, { clientX: 10, clientY: 10 });
    fireEvent.pointerLeave(button);
    expect(button.style.getPropertyValue("--light-x")).toBe("50%");
    expect(button.style.getPropertyValue("--light-y")).toBe("50%");
  });
});
