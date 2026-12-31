import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_SONG_TITLE, EmptySongHeader } from "./EmptySongHeader";

const mocks = vi.hoisted(() => ({
  isTauri: vi.fn(() => true),
  readImageDataUrl: vi.fn(() => Promise.resolve("data:image/png;base64,SRC")),
  open: vi.fn<() => Promise<unknown>>(() => Promise.resolve("C:\\pic.png")),
}));
vi.mock("../lib/tauri", () => ({ isTauri: mocks.isTauri, readImageDataUrl: mocks.readImageDataUrl }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ open: mocks.open }));
vi.mock("../dialogs/ThumbnailCropDialog", () => ({
  ThumbnailCropDialog: (props: { onConfirm: (url: string) => void; onCancel: () => void }) => (
    <div>
      <button onClick={() => props.onConfirm("data:image/png;base64,CROPPED")}>confirm crop</button>
      <button onClick={props.onCancel}>cancel crop</button>
    </div>
  ),
}));

function setup(title = "", image: string | null = null) {
  const onTitleChange = vi.fn();
  const onImageChange = vi.fn();
  const view = render(
    <EmptySongHeader title={title} image={image} onTitleChange={onTitleChange} onImageChange={onImageChange} />,
  );
  return { ...view, onTitleChange, onImageChange };
}

beforeEach(() => {
  mocks.open.mockReset().mockResolvedValue("C:\\pic.png");
});

describe("EmptySongHeader", () => {
  it("has the song header layout, the default title and the default tile, with no backdrop", () => {
    const { container } = setup();
    expect(container.querySelector(".file-header .file-header__tile")).not.toBeNull();
    expect(container.querySelector(".file-header__image")).toBeNull();
    expect(container.querySelector(".file-header__backdrop")).toBeNull();
    expect(screen.getByText(DEFAULT_SONG_TITLE)).toBeTruthy();
  });

  it("the tile holds a folder icon overlay that CSS reveals on hover", () => {
    const { container } = setup();
    expect(container.querySelector(".file-header__tile .file-header__tile-overlay svg")).not.toBeNull();
  });

  it("shows the chosen image in the tile and as the blurred backdrop", () => {
    const { container } = setup("", "data:image/png;base64,X");
    expect(container.querySelector(".file-header__image")).not.toBeNull();
    expect(container.querySelector(".file-header__backdrop-image")).not.toBeNull();
  });

  it("choosing an image opens the picker, then the crop, and reports the cropped image", async () => {
    const { onImageChange } = setup();
    fireEvent.click(screen.getByLabelText("Choose song image"));
    fireEvent.click(await screen.findByText("confirm crop"));
    expect(onImageChange).toHaveBeenCalledWith("data:image/png;base64,CROPPED");
  });

  it("cancelling the picker or the crop changes nothing", async () => {
    mocks.open.mockResolvedValue(null);
    const { onImageChange } = setup();
    fireEvent.click(screen.getByLabelText("Choose song image"));
    await Promise.resolve();
    expect(screen.queryByText("confirm crop")).toBeNull();
    mocks.open.mockResolvedValue("C:\\pic.png");
    fireEvent.click(screen.getByLabelText("Choose song image"));
    fireEvent.click(await screen.findByText("cancel crop"));
    expect(onImageChange).not.toHaveBeenCalled();
  });

  it("clicking the title makes it editable, starting from empty when the title is the default", () => {
    setup();
    fireEvent.click(screen.getByLabelText("Edit song title"));
    expect((screen.getByLabelText("Song title") as HTMLInputElement).value).toBe("");
  });

  it("clicking the title edits the current custom title", () => {
    setup("Nocturne");
    fireEvent.click(screen.getByLabelText("Edit song title"));
    expect((screen.getByLabelText("Song title") as HTMLInputElement).value).toBe("Nocturne");
  });

  it("saves the trimmed title when focus leaves the box", () => {
    const { onTitleChange } = setup();
    fireEvent.click(screen.getByLabelText("Edit song title"));
    const input = screen.getByLabelText("Song title");
    fireEvent.change(input, { target: { value: "  Etude  " } });
    fireEvent.blur(input);
    expect(onTitleChange).toHaveBeenCalledWith("Etude");
    expect(screen.queryByLabelText("Song title")).toBeNull();
  });

  it("saves with the check button and with Enter", () => {
    const { onTitleChange } = setup();
    fireEvent.click(screen.getByLabelText("Edit song title"));
    fireEvent.change(screen.getByLabelText("Song title"), { target: { value: "A" } });
    fireEvent.click(screen.getByLabelText("Save title"));
    expect(onTitleChange).toHaveBeenLastCalledWith("A");
    fireEvent.click(screen.getByLabelText("Edit song title"));
    fireEvent.change(screen.getByLabelText("Song title"), { target: { value: "B" } });
    fireEvent.keyDown(screen.getByLabelText("Song title"), { key: "Enter" });
    expect(onTitleChange).toHaveBeenLastCalledWith("B");
  });

  it("Escape cancels without saving, even though the box then loses focus", () => {
    const { onTitleChange } = setup("Keep");
    fireEvent.click(screen.getByLabelText("Edit song title"));
    const input = screen.getByLabelText("Song title");
    fireEvent.change(input, { target: { value: "Dropped" } });
    fireEvent.keyDown(input, { key: "Escape" });
    fireEvent.blur(input);
    expect(onTitleChange).not.toHaveBeenCalled();
    expect(screen.getByText("Keep")).toBeTruthy();
  });

  it("clearing the box saves an empty title, which shows the default again", () => {
    const { onTitleChange } = setup("Keep");
    fireEvent.click(screen.getByLabelText("Edit song title"));
    fireEvent.change(screen.getByLabelText("Song title"), { target: { value: "   " } });
    fireEvent.blur(screen.getByLabelText("Song title"));
    expect(onTitleChange).toHaveBeenCalledWith("");
  });
});
