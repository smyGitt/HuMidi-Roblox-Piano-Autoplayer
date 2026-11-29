import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SavedSongsPanel, type SavedSong } from "./SavedSongsPanel";

function save(name: string, songId: string, songName: string): SavedSong {
  return { filepath: `C:\\saves\\${name}.json`, saveName: name, songName, timeStr: "10:00", songId };
}

function panel(saves: SavedSong[], thumbnails: Record<string, string> = {}) {
  const handlers = {
    onRefresh: vi.fn(),
    onOpenAll: vi.fn(),
    onSaveClick: vi.fn(),
    onChangeImage: vi.fn(),
    onLoad: vi.fn(),
    onLoadAndEdit: vi.fn(),
    onRename: vi.fn(),
    onDelete: vi.fn(),
  };
  const view = render(<SavedSongsPanel saves={saves} thumbnails={thumbnails} {...handlers} />);
  return { ...view, ...handlers };
}

const SAVES = [save("one", "s1", "Moonlight"), save("two", "s2", "Etude"), save("three", "s1", "Moonlight")];

describe("SavedSongsPanel", () => {
  it("shows a placeholder when there are no saves", () => {
    panel([]);
    expect(screen.getByText("No saved songs.")).toBeTruthy();
  });

  it("is not wrapped in a card", () => {
    const { container } = panel(SAVES);
    expect(container.querySelector(".card")).toBeNull();
  });

  it("shows one folder per song, with its save count, and no save rows yet", () => {
    const { container } = panel(SAVES);
    expect(container.querySelectorAll(".folder-tile")).toHaveLength(2);
    expect(screen.getByRole("button", { name: "Moonlight, 2 saves" })).toBeTruthy();
    expect(container.querySelectorAll(".save-card")).toHaveLength(0);
  });

  it("gives a folder its song's thumbnail and the others the placeholder", () => {
    const { container } = panel(SAVES, { s1: "data:image/png;base64,AAA" });
    const [first, second] = [...container.querySelectorAll(".folder-tile")];
    expect(first.querySelector("img")?.getAttribute("src")).toBe("data:image/png;base64,AAA");
    expect(second.querySelector(".folder-tile__placeholder")).not.toBeNull();
  });

  it("opening a folder lists only that song's saves", () => {
    const { container } = panel(SAVES);
    fireEvent.click(screen.getByRole("button", { name: "Moonlight, 2 saves" }));
    expect([...container.querySelectorAll(".save-card")].map((c) => c.textContent)).toEqual([
      expect.stringContaining("one"),
      expect.stringContaining("three"),
    ]);
    expect(container.querySelectorAll(".folder-tile")).toHaveLength(0);
  });

  it("clicking a save row expands it with the save actions instead of opening a dialog", () => {
    const { onSaveClick } = panel(SAVES);
    fireEvent.click(screen.getByRole("button", { name: "Moonlight, 2 saves" }));
    expect(screen.queryByRole("button", { name: "Load" })).toBeNull();
    fireEvent.click(screen.getByText("three"));
    for (const name of ["Load", "Load and Edit", "Rename", "Delete"]) {
      expect(screen.getByRole("button", { name })).toBeTruthy();
    }
    expect(onSaveClick).not.toHaveBeenCalled();
  });

  it("clicking the expanded row again collapses it", () => {
    panel(SAVES);
    fireEvent.click(screen.getByRole("button", { name: "Moonlight, 2 saves" }));
    fireEvent.click(screen.getByText("three"));
    fireEvent.click(screen.getByText("three"));
    expect(screen.queryByRole("button", { name: "Load" })).toBeNull();
  });

  it("only one row is expanded at a time", () => {
    panel(SAVES);
    fireEvent.click(screen.getByRole("button", { name: "Moonlight, 2 saves" }));
    fireEvent.click(screen.getByText("one"));
    fireEvent.click(screen.getByText("three"));
    expect(screen.getAllByRole("button", { name: "Load" })).toHaveLength(1);
  });

  it("clicking an action does not collapse the row", () => {
    panel(SAVES);
    fireEvent.click(screen.getByRole("button", { name: "Moonlight, 2 saves" }));
    fireEvent.click(screen.getByText("three"));
    const ask = vi.spyOn(window, "prompt").mockReturnValue(null);
    fireEvent.click(screen.getByRole("button", { name: "Rename" }));
    ask.mockRestore();
    expect(screen.getByRole("button", { name: "Load" })).toBeTruthy();
  });

  it("Load and Load and Edit report the expanded save's path", () => {
    const { onLoad, onLoadAndEdit } = panel(SAVES);
    fireEvent.click(screen.getByRole("button", { name: "Moonlight, 2 saves" }));
    fireEvent.click(screen.getByText("three"));
    fireEvent.click(screen.getByRole("button", { name: "Load" }));
    fireEvent.click(screen.getByRole("button", { name: "Load and Edit" }));
    expect(onLoad).toHaveBeenCalledWith(SAVES[2].filepath);
    expect(onLoadAndEdit).toHaveBeenCalledWith(SAVES[2].filepath);
  });

  it("Rename asks for a new name and reports it", () => {
    const { onRename } = panel(SAVES);
    const ask = vi.spyOn(window, "prompt").mockReturnValue("renamed");
    fireEvent.click(screen.getByRole("button", { name: "Moonlight, 2 saves" }));
    fireEvent.click(screen.getByText("three"));
    fireEvent.click(screen.getByRole("button", { name: "Rename" }));
    expect(ask).toHaveBeenCalledWith("New name", "three");
    expect(onRename).toHaveBeenCalledWith(SAVES[2].filepath, "renamed");
    ask.mockRestore();
  });

  it("Rename does nothing when the prompt is cancelled or left unchanged", () => {
    const { onRename } = panel(SAVES);
    const ask = vi.spyOn(window, "prompt");
    fireEvent.click(screen.getByRole("button", { name: "Moonlight, 2 saves" }));
    fireEvent.click(screen.getByText("three"));
    ask.mockReturnValueOnce(null);
    fireEvent.click(screen.getByRole("button", { name: "Rename" }));
    ask.mockReturnValueOnce("three");
    fireEvent.click(screen.getByRole("button", { name: "Rename" }));
    ask.mockReturnValueOnce("   ");
    fireEvent.click(screen.getByRole("button", { name: "Rename" }));
    expect(onRename).not.toHaveBeenCalled();
    ask.mockRestore();
  });

  it("Delete reports the save only after confirming", () => {
    const { onDelete } = panel(SAVES);
    const confirm = vi.spyOn(window, "confirm");
    fireEvent.click(screen.getByRole("button", { name: "Moonlight, 2 saves" }));
    fireEvent.click(screen.getByText("three"));
    confirm.mockReturnValueOnce(false);
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(onDelete).not.toHaveBeenCalled();
    confirm.mockReturnValueOnce(true);
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(confirm).toHaveBeenLastCalledWith('Delete "three"? This cannot be undone.');
    expect(onDelete).toHaveBeenCalledWith(SAVES[2].filepath);
    confirm.mockRestore();
  });

  it("collapses when the expanded save disappears", () => {
    const handlers = panel(SAVES);
    fireEvent.click(screen.getByRole("button", { name: "Moonlight, 2 saves" }));
    fireEvent.click(screen.getByText("three"));
    const { rerender, onRefresh, onOpenAll, onSaveClick, onChangeImage, onLoad, onLoadAndEdit, onRename, onDelete } = handlers;
    rerender(
      <SavedSongsPanel
        saves={[SAVES[0], SAVES[1]]}
        thumbnails={{}}
        onRefresh={onRefresh}
        onOpenAll={onOpenAll}
        onSaveClick={onSaveClick}
        onChangeImage={onChangeImage}
        onLoad={onLoad}
        onLoadAndEdit={onLoadAndEdit}
        onRename={onRename}
        onDelete={onDelete}
      />,
    );
    expect(screen.queryByRole("button", { name: "Load" })).toBeNull();
  });

  it("the back button returns to the folders", () => {
    const { container } = panel(SAVES);
    fireEvent.click(screen.getByRole("button", { name: "Moonlight, 2 saves" }));
    fireEvent.click(screen.getByTitle("Back to folders"));
    expect(container.querySelectorAll(".folder-tile")).toHaveLength(2);
    expect(container.querySelectorAll(".save-card")).toHaveLength(0);
  });

  it("returns to the folders when the open folder's saves are gone", () => {
    const { container, rerender, onRefresh, onOpenAll, onSaveClick, onChangeImage, onLoad, onLoadAndEdit, onRename, onDelete } = panel(SAVES);
    fireEvent.click(screen.getByRole("button", { name: "Moonlight, 2 saves" }));
    rerender(
      <SavedSongsPanel
        saves={[save("two", "s2", "Etude")]}
        thumbnails={{}}
        onRefresh={onRefresh}
        onOpenAll={onOpenAll}
        onSaveClick={onSaveClick}
        onChangeImage={onChangeImage}
        onLoad={onLoad}
        onLoadAndEdit={onLoadAndEdit}
        onRename={onRename}
        onDelete={onDelete}
      />,
    );
    expect(container.querySelectorAll(".folder-tile")).toHaveLength(1);
    expect(container.querySelectorAll(".save-card")).toHaveLength(0);
  });

  it("has no title", () => {
    panel(SAVES);
    expect(screen.queryByText("SAVED SONGS")).toBeNull();
  });

  it("keeps the refresh button", () => {
    const { onRefresh } = panel(SAVES);
    fireEvent.click(screen.getByTitle("Refresh"));
    expect(onRefresh).toHaveBeenCalledTimes(1);
  });

  it("has no bar above the folders, so nothing takes space before them", () => {
    const { container } = panel(SAVES);
    expect(container.querySelector(".saved-songs__bar")).toBeNull();
  });

  it("makes All saves the very first item, a plain tile that is not a folder", () => {
    const { container, onOpenAll } = panel(SAVES);
    const first = container.querySelector(".saved-songs__folders")!.firstElementChild!;
    expect(first.getAttribute("title")).toBe("All saves");
    expect(first.classList.contains("folder-tile")).toBe(false);
    fireEvent.click(first);
    expect(onOpenAll).toHaveBeenCalledTimes(1);
  });

  it("shows the All saves tile even when there are no saves", () => {
    const { container } = panel([]);
    expect(container.querySelector(".saved-songs__folders")!.firstElementChild!.getAttribute("title")).toBe("All saves");
    expect(screen.getByText("No saved songs.")).toBeTruthy();
  });

  it("inside a folder, shows the song's thumbnail beside its title", () => {
    const { container } = panel(SAVES, { s1: "data:image/png;base64,AAA" });
    fireEvent.click(screen.getByRole("button", { name: "Moonlight, 2 saves" }));
    const head = container.querySelector(".folder-view__head")!;
    expect(head.querySelector("img")?.getAttribute("src")).toBe("data:image/png;base64,AAA");
    expect(head.querySelector(".folder-view__title")?.textContent).toBe("Moonlight");
  });

  it("inside a folder, shows the music icon when the song has no thumbnail", () => {
    const { container } = panel(SAVES);
    fireEvent.click(screen.getByRole("button", { name: "Moonlight, 2 saves" }));
    const head = container.querySelector(".folder-view__head")!;
    expect(head.querySelector("img")).toBeNull();
    expect(head.querySelector(".folder-view__placeholder")).not.toBeNull();
  });

  it("the Edit button asks to change that song's image", () => {
    const { onChangeImage } = panel(SAVES);
    fireEvent.click(screen.getByRole("button", { name: "Moonlight, 2 saves" }));
    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    expect(onChangeImage).toHaveBeenCalledWith("s1");
  });

  it("the folder thumbnail has a change picture button that asks to change that song's image", () => {
    const { onChangeImage } = panel(SAVES, { s1: "data:image/png;base64,AAA" });
    fireEvent.click(screen.getByRole("button", { name: "Moonlight, 2 saves" }));
    fireEvent.click(screen.getByRole("button", { name: "Change picture" }));
    expect(onChangeImage).toHaveBeenCalledWith("s1");
  });

  it("the change picture button is available on the placeholder too", () => {
    const { container, onChangeImage } = panel(SAVES);
    fireEvent.click(screen.getByRole("button", { name: "Moonlight, 2 saves" }));
    const button = container.querySelector(".folder-view__image")!.querySelector("button")!;
    expect(button.getAttribute("aria-label")).toBe("Change picture");
    fireEvent.click(button);
    expect(onChangeImage).toHaveBeenCalledWith("s1");
  });

  it("the More info button opens the first save of the folder", () => {
    const { onSaveClick } = panel(SAVES);
    fireEvent.click(screen.getByRole("button", { name: "Moonlight, 2 saves" }));
    fireEvent.click(screen.getByRole("button", { name: "More info" }));
    expect(onSaveClick).toHaveBeenCalledWith(SAVES[0]);
  });

  it("lists the saves as table rows with a name and a time", () => {
    const { container } = panel(SAVES);
    fireEvent.click(screen.getByRole("button", { name: "Moonlight, 2 saves" }));
    const rows = container.querySelectorAll('[role="row"]');
    expect(rows).toHaveLength(2);
    expect([...rows[0].querySelectorAll('[role="cell"]')].map((c) => c.textContent)).toEqual(["one", "10:00"]);
  });

  it("inside a folder, shows the folder name and the back button instead", () => {
    const { container } = panel(SAVES);
    fireEvent.click(screen.getByRole("button", { name: "Moonlight, 2 saves" }));
    expect(screen.getByTitle("Back to folders")).toBeTruthy();
    expect(container.querySelector(".folder-view__title")?.textContent).toBe("Moonlight");
    expect(screen.queryByTitle("All saves")).toBeNull();
  });
});
