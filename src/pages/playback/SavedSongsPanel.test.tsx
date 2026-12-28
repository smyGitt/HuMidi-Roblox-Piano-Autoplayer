import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { SongFolder } from "../../lib/tauri";
import { SavedSongsPanel, type SavedSong } from "./SavedSongsPanel";

function save(name: string, songId: string, songName: string): SavedSong {
  return { filepath: `C:\\saves\\${name}.json`, saveName: name, songName, timeStr: "10:00", songId };
}

function folder(songId: string, name: string, midiPath: string | null): SongFolder {
  return { song_id: songId, name, midi_path: midiPath };
}

function panel(saves: SavedSong[], thumbnails: Record<string, string> = {}, folders: SongFolder[] = []) {
  const handlers = {
    onAddMidi: vi.fn(),
    onRenameFolder: vi.fn().mockResolvedValue(null),
    onReplaceMidi: vi.fn(),
    onLoadMidi: vi.fn(),
    onRefresh: vi.fn(),
    onOpenAll: vi.fn(),
    onChangeImage: vi.fn(),
    onRemoveImage: vi.fn(),
    onLoad: vi.fn(),
    onLoadAndEdit: vi.fn(),
    onRename: vi.fn(),
    onDelete: vi.fn(),
  };
  const view = render(<SavedSongsPanel saves={saves} thumbnails={thumbnails} folders={folders} {...handlers} />);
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
    panel(SAVES);
    fireEvent.click(screen.getByRole("button", { name: "Moonlight, 2 saves" }));
    expect(screen.queryByRole("button", { name: "Load" })).toBeNull();
    fireEvent.click(screen.getByText("three"));
    for (const name of ["Load", "Load and Edit", "Rename", "Delete"]) {
      expect(screen.getByRole("button", { name })).toBeTruthy();
    }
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
    const { rerender, onRefresh, onOpenAll, onChangeImage, onRemoveImage, onLoad, onLoadAndEdit, onRename, onDelete, onAddMidi, onRenameFolder, onReplaceMidi, onLoadMidi } = handlers;
    rerender(
      <SavedSongsPanel
        saves={[SAVES[0], SAVES[1]]}
        thumbnails={{}}
        folders={[]}
        onAddMidi={onAddMidi}
        onRenameFolder={onRenameFolder}
        onReplaceMidi={onReplaceMidi}
        onLoadMidi={onLoadMidi}
        onRefresh={onRefresh}
        onOpenAll={onOpenAll}
        onChangeImage={onChangeImage}
        onRemoveImage={onRemoveImage}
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
    const { container, rerender, onRefresh, onOpenAll, onChangeImage, onRemoveImage, onLoad, onLoadAndEdit, onRename, onDelete, onAddMidi, onRenameFolder, onReplaceMidi, onLoadMidi } = panel(SAVES);
    fireEvent.click(screen.getByRole("button", { name: "Moonlight, 2 saves" }));
    rerender(
      <SavedSongsPanel
        saves={[save("two", "s2", "Etude")]}
        thumbnails={{}}
        folders={[]}
        onAddMidi={onAddMidi}
        onRenameFolder={onRenameFolder}
        onReplaceMidi={onReplaceMidi}
        onLoadMidi={onLoadMidi}
        onRefresh={onRefresh}
        onOpenAll={onOpenAll}
        onChangeImage={onChangeImage}
        onRemoveImage={onRemoveImage}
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

  describe("the view all button", () => {
    it("shows the text View over All on two lines and no icon, still named All saves", () => {
      panel(SAVES);
      const tile = screen.getByRole("button", { name: "All saves" });
      expect(tile.querySelector("svg")).toBeNull();
      const lines = [...tile.querySelectorAll(".all-saves-tile__line")].map((l) => l.textContent);
      expect(lines).toEqual(["View", "All"]);
    });

    it("still opens all saves when clicked", () => {
      const { onOpenAll } = panel(SAVES);
      fireEvent.click(screen.getByTitle("All saves"));
      expect(onOpenAll).toHaveBeenCalledTimes(1);
    });

    it("in list view it is a row reading View All with no icon", () => {
      panel(SAVES);
      fireEvent.click(screen.getByRole("button", { name: "List view" }));
      const row = screen.getByRole("button", { name: "All saves" });
      expect(row.querySelector("svg")).toBeNull();
      expect(row.textContent).toBe("View All");
    });
  });

  describe("the search bar", () => {
    function search(): HTMLInputElement {
      return screen.getByLabelText("Search") as HTMLInputElement;
    }

    function type(value: string) {
      fireEvent.change(search(), { target: { value } });
    }

    it("is the first row of the folders view, with nothing above it", () => {
      const { container } = panel(SAVES);
      const panelElement = container.querySelector(".saved-songs") as HTMLElement;
      const view = panelElement.children[0] as HTMLElement;
      expect(view.classList.contains("folders-view")).toBe(true);
      expect(view.children[0].classList.contains("saved-songs__search")).toBe(true);
      expect(container.querySelector(".saved-songs__toolbar")).toBeNull();
      expect(search().placeholder).toBe("Search");
    });

    it("the folders view is one wrapper holding the search row, the folders and the empty messages", () => {
      const { container } = panel(SAVES);
      const view = container.querySelector(".folders-view") as HTMLElement;
      expect(container.querySelectorAll(".folders-view")).toHaveLength(1);
      expect(view.querySelector(".saved-songs__search")).not.toBeNull();
      expect(view.querySelector(".saved-songs__folders")).not.toBeNull();
      type("zzz");
      expect(within(view).getByText("No folders match your search.")).toBeTruthy();
    });

    it("an empty library's message is inside the folders view too", () => {
      const { container } = panel([]);
      const view = container.querySelector(".folders-view") as HTMLElement;
      expect(within(view).getByText("No saved songs.")).toBeTruthy();
    });

    it("there is no folders view wrapper inside a folder, where the search row stays under the toolbar", () => {
      const { container } = panel(SAVES);
      fireEvent.click(screen.getByRole("button", { name: "Moonlight, 2 saves" }));
      expect(container.querySelector(".folders-view")).toBeNull();
      const panelElement = container.querySelector(".saved-songs") as HTMLElement;
      expect(panelElement.children[1].classList.contains("saved-songs__search")).toBe(true);
    });

    it("is a full row: the field, then Refresh list, then the grid and list buttons, all in the same row", () => {
      const { container } = panel(SAVES);
      const row = container.querySelector(".saved-songs__search") as HTMLElement;
      const children = [...row.children];
      expect(children[0]).toBe(search());
      expect(children[1].textContent).toContain("Refresh list");
      expect(children[2].classList.contains("saved-songs__views")).toBe(true);
      expect(within(children[2] as HTMLElement).getByRole("button", { name: "Grid view" })).toBeTruthy();
      expect(within(children[2] as HTMLElement).getByRole("button", { name: "List view" })).toBeTruthy();
      expect(children).toHaveLength(3);
    });

    it("inside a folder the row is the field and Refresh list, under the Back to folders toolbar", () => {
      const { container } = panel(SAVES);
      fireEvent.click(screen.getByRole("button", { name: "Moonlight, 2 saves" }));
      const panelElement = container.querySelector(".saved-songs") as HTMLElement;
      expect(panelElement.children[0].classList.contains("saved-songs__toolbar")).toBe(true);
      expect(panelElement.children[0].textContent).toBe("Back to folders");
      const row = container.querySelector(".saved-songs__search") as HTMLElement;
      expect([...row.children].map((c) => c.textContent)).toEqual(["", "Refresh list"]);
    });

    it("filters the folders by name without caring about case", () => {
      const { container } = panel(SAVES);
      type("moon");
      expect([...container.querySelectorAll(".folder-tile")].map((t) => t.getAttribute("aria-label"))).toEqual([
        "Moonlight, 2 saves",
      ]);
    });

    it("keeps the All saves and Add MIDI files tiles while filtering", () => {
      panel(SAVES);
      type("zzz");
      expect(screen.getByTitle("All saves")).toBeTruthy();
      expect(screen.getByTitle("Add MIDI files")).toBeTruthy();
    });

    it("says so when no folder matches, and clearing the search brings them back", () => {
      const { container } = panel(SAVES);
      type("zzz");
      expect(container.querySelectorAll(".folder-tile")).toHaveLength(0);
      expect(screen.getByText("No folders match your search.")).toBeTruthy();
      type("");
      expect(container.querySelectorAll(".folder-tile")).toHaveLength(2);
      expect(screen.queryByText("No folders match your search.")).toBeNull();
    });

    it("filters the list view the same way", () => {
      const { container } = panel(SAVES);
      fireEvent.click(screen.getByRole("button", { name: "List view" }));
      type("etu");
      expect([...container.querySelectorAll(".folder-row")].map((r) => r.getAttribute("aria-label"))).toEqual([
        "Etude, 1 save",
      ]);
    });

    it("does not say no folders match when there are no folders at all", () => {
      panel([]);
      type("x");
      expect(screen.queryByText("No folders match your search.")).toBeNull();
    });

    it("inside a folder it filters the saves by name", () => {
      const { container } = panel(SAVES);
      fireEvent.click(screen.getByRole("button", { name: "Moonlight, 2 saves" }));
      type("thr");
      expect([...container.querySelectorAll(".save-row .save-card__name")].map((n) => n.textContent)).toEqual(["three"]);
    });

    it("inside a folder it says so when no save matches, but not for an empty folder", () => {
      panel(SAVES);
      fireEvent.click(screen.getByRole("button", { name: "Moonlight, 2 saves" }));
      type("zzz");
      expect(screen.getByText("No saves match your search.")).toBeTruthy();
      expect(screen.queryByText("Uhh.. not seeing any saves here")).toBeNull();
    });

    it("starts empty again after opening a folder and after going back", () => {
      panel(SAVES);
      type("moon");
      fireEvent.click(screen.getByRole("button", { name: "Moonlight, 2 saves" }));
      expect(search().value).toBe("");
      type("thr");
      fireEvent.click(screen.getByTitle("Back to folders"));
      expect(search().value).toBe("");
    });
  });

  describe("grid and list view of the folders", () => {
    const THUMBS = { s1: "data:image/png;base64,AAA" };

    function toggle(name: string): HTMLElement {
      return screen.getByRole("button", { name });
    }

    it("has a grid view and a list view button, grid pressed first, each with an icon", () => {
      panel(SAVES);
      expect(toggle("Grid view").getAttribute("aria-pressed")).toBe("true");
      expect(toggle("List view").getAttribute("aria-pressed")).toBe("false");
      expect(toggle("Grid view").querySelector("svg")).not.toBeNull();
      expect(toggle("List view").querySelector("svg")).not.toBeNull();
    });

    it("starts as the square tiles", () => {
      const { container } = panel(SAVES);
      expect(container.querySelectorAll(".folder-tile")).toHaveLength(2);
      expect(container.querySelectorAll(".folder-row")).toHaveLength(0);
    });

    it("List view shows one row per folder with its name and save count instead of tiles", () => {
      const { container } = panel(SAVES);
      fireEvent.click(toggle("List view"));
      expect(toggle("List view").getAttribute("aria-pressed")).toBe("true");
      expect(toggle("Grid view").getAttribute("aria-pressed")).toBe("false");
      expect(container.querySelectorAll(".folder-tile")).toHaveLength(0);
      const rows = [...container.querySelectorAll(".folder-row[aria-label]")];
      expect(rows.map((r) => r.getAttribute("aria-label"))).toEqual(["Moonlight, 2 saves", "Etude, 1 save"]);
      expect(rows[0].textContent).toContain("Moonlight");
      expect(rows[0].textContent).toContain("2");
    });

    it("a list row shows the folder thumbnail, or a placeholder without one", () => {
      const { container } = panel(SAVES, THUMBS);
      fireEvent.click(toggle("List view"));
      const [first, second] = [...container.querySelectorAll(".folder-row[aria-label]")];
      expect(first.querySelector("img")?.getAttribute("src")).toBe("data:image/png;base64,AAA");
      expect(second.querySelector("img")).toBeNull();
      expect(second.querySelector(".folder-row__placeholder")).not.toBeNull();
    });

    it("clicking a list row opens that folder", () => {
      panel(SAVES);
      fireEvent.click(toggle("List view"));
      fireEvent.click(screen.getByRole("button", { name: "Moonlight, 2 saves" }));
      expect(screen.getByTitle("Back to folders")).toBeTruthy();
      expect(screen.getByText("three")).toBeTruthy();
    });

    it("keeps All saves and Add MIDI files in list view, in the same places", () => {
      const { container, onOpenAll, onAddMidi } = panel(SAVES);
      fireEvent.click(toggle("List view"));
      const items = [...container.querySelector(".saved-songs__folders")!.children];
      expect(items[0].getAttribute("title")).toBe("All saves");
      expect(items[items.length - 1].getAttribute("title")).toBe("Add MIDI files");
      fireEvent.click(screen.getByTitle("All saves"));
      fireEvent.click(screen.getByTitle("Add MIDI files"));
      expect(onOpenAll).toHaveBeenCalledTimes(1);
      expect(onAddMidi).toHaveBeenCalledTimes(1);
    });

    it("Grid view brings the tiles back", () => {
      const { container } = panel(SAVES);
      fireEvent.click(toggle("List view"));
      fireEvent.click(toggle("Grid view"));
      expect(container.querySelectorAll(".folder-tile")).toHaveLength(2);
      expect(container.querySelectorAll(".folder-row")).toHaveLength(0);
    });

    it("the toggle is only above the folders, not inside a folder", () => {
      panel(SAVES);
      fireEvent.click(screen.getByRole("button", { name: "Moonlight, 2 saves" }));
      expect(screen.queryByRole("button", { name: "Grid view" })).toBeNull();
      expect(screen.queryByRole("button", { name: "List view" })).toBeNull();
    });

    it("remembers the list view after opening a folder and going back", () => {
      const { container } = panel(SAVES);
      fireEvent.click(toggle("List view"));
      fireEvent.click(screen.getByRole("button", { name: "Moonlight, 2 saves" }));
      fireEvent.click(screen.getByTitle("Back to folders"));
      expect(container.querySelectorAll(".folder-tile")).toHaveLength(0);
      expect(toggle("List view").getAttribute("aria-pressed")).toBe("true");
    });

    it("an empty library still shows the placeholder text in list view", () => {
      panel([]);
      fireEvent.click(toggle("List view"));
      expect(screen.getByText("No saved songs.")).toBeTruthy();
    });
  });

  it("the refresh button says Refresh list and refreshes", () => {
    const { onRefresh } = panel(SAVES);
    const button = screen.getByRole("button", { name: "Refresh list" });
    expect(button.textContent).toContain("Refresh list");
    fireEvent.click(button);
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

  it("puts the single add tile last, after all the folders, and it is not a folder", () => {
    const { container } = panel(SAVES);
    const last = container.querySelector(".saved-songs__folders")!.lastElementChild!;
    expect(last.getAttribute("title")).toBe("Add MIDI files");
    expect(last.classList.contains("folder-tile")).toBe(false);
  });

  it("has one add tile only, no separate bulk add tile", () => {
    panel(SAVES);
    expect(screen.queryByTitle("Add folder")).toBeNull();
    expect(screen.getAllByTitle("Add MIDI files")).toHaveLength(1);
  });

  it("the add tile asks to add MIDI files", () => {
    const { onAddMidi } = panel(SAVES);
    fireEvent.click(screen.getByTitle("Add MIDI files"));
    expect(onAddMidi).toHaveBeenCalledTimes(1);
  });

  it("the add tile shrinks on hover like the other tiles", () => {
    panel([]);
    expect(screen.getByTitle("Add MIDI files").classList.contains("all-saves-tile")).toBe(true);
  });

  it("shows a folder with no saves from the folder list, before the add tile", () => {
    const { container } = panel(SAVES, {}, [folder("f1", "New folder", null)]);
    const tiles = [...container.querySelector(".saved-songs__folders")!.children];
    expect(tiles[tiles.length - 1].getAttribute("title")).toBe("Add MIDI files");
    const empty = screen.getByRole("button", { name: "New folder, 0 saves" });
    expect(empty.querySelector(".folder-tile__placeholder")).not.toBeNull();
    expect(container.querySelectorAll(".folder-tile")).toHaveLength(3);
  });

  it("does not show a folder twice when it also has saves", () => {
    const { container } = panel(SAVES, {}, [folder("s1", "Moonlight.mid", "C:\\midi\\Moonlight.mid")]);
    expect(container.querySelectorAll(".folder-tile")).toHaveLength(2);
  });

  it("takes the folder name from the folder list, not from its saves", () => {
    panel(SAVES, {}, [folder("s1", "Renamed.mid", "C:\\midi\\Renamed.mid")]);
    expect(screen.getByRole("button", { name: "Renamed.mid, 2 saves" })).toBeTruthy();
  });

  it("an empty folder opens to an empty table", () => {
    const { container } = panel([], {}, [folder("f1", "New folder", null)]);
    fireEvent.click(screen.getByRole("button", { name: "New folder, 0 saves" }));
    expect(container.querySelector(".folder-view__title")?.textContent).toBe("New folder");
    expect(container.querySelectorAll('[role="row"]')).toHaveLength(0);
    expect(screen.getByText("Uhh.. not seeing any saves here")).toBeTruthy();
  });

  it("an empty folder removes the no saved songs placeholder", () => {
    panel([], {}, [folder("f1", "New folder", null)]);
    expect(screen.queryByText("No saved songs.")).toBeNull();
  });

  it("the folder view has a Load button that loads the folder's MIDI directly", () => {
    const { onLoadMidi } = panel(SAVES, {}, [folder("s1", "Moonlight.mid", "C:\\midi\\Moonlight.mid")]);
    fireEvent.click(screen.getByRole("button", { name: "Moonlight.mid, 2 saves" }));
    fireEvent.click(screen.getByRole("button", { name: "Load MIDI" }));
    expect(onLoadMidi).toHaveBeenCalledWith("s1");
  });

  it("Load MIDI is disabled while the folder has no MIDI", () => {
    const { onLoadMidi } = panel([], {}, [folder("f1", "New folder", null)]);
    fireEvent.click(screen.getByRole("button", { name: "New folder, 0 saves" }));
    const load = screen.getByRole("button", { name: "Load MIDI" }) as HTMLButtonElement;
    expect(load.disabled).toBe(true);
    fireEvent.click(load);
    expect(onLoadMidi).not.toHaveBeenCalled();
  });

  it("Load MIDI is disabled for a folder known only from saves, with no stored MIDI path", () => {
    panel(SAVES);
    fireEvent.click(screen.getByRole("button", { name: "Moonlight, 2 saves" }));
    expect((screen.getByRole("button", { name: "Load MIDI" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("the folder view has no Replace MIDI or Choose MIDI button, with or without a MIDI", () => {
    panel(SAVES, {}, [folder("s1", "Moonlight.mid", "C:\\midi\\Moonlight.mid")]);
    fireEvent.click(screen.getByRole("button", { name: "Moonlight.mid, 2 saves" }));
    expect(screen.queryByRole("button", { name: "Replace MIDI" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Choose MIDI" })).toBeNull();
  });

  it("an empty folder has no Choose MIDI button either, and the MIDI is changed from Edit", () => {
    const { onReplaceMidi } = panel([], {}, [folder("f1", "New folder", null)]);
    fireEvent.click(screen.getByRole("button", { name: "New folder, 0 saves" }));
    expect(screen.queryByRole("button", { name: "Choose MIDI" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    fireEvent.click(screen.getByRole("button", { name: "Browse" }));
    expect(onReplaceMidi).toHaveBeenCalledWith("f1");
  });

  it("returns to the folders when an open empty folder disappears from the list", () => {
    const { container, rerender, onRefresh, onOpenAll, onChangeImage, onRemoveImage, onLoad, onLoadAndEdit, onRename, onDelete, onAddMidi, onRenameFolder, onReplaceMidi, onLoadMidi } = panel([], {}, [folder("f1", "New folder", null)]);
    fireEvent.click(screen.getByRole("button", { name: "New folder, 0 saves" }));
    rerender(
      <SavedSongsPanel
        saves={[]}
        thumbnails={{}}
        folders={[]}
        onRefresh={onRefresh}
        onOpenAll={onOpenAll}
        onChangeImage={onChangeImage}
        onRemoveImage={onRemoveImage}
        onLoad={onLoad}
        onLoadAndEdit={onLoadAndEdit}
        onRename={onRename}
        onDelete={onDelete}
        onAddMidi={onAddMidi}
        onRenameFolder={onRenameFolder}
        onReplaceMidi={onReplaceMidi}
        onLoadMidi={onLoadMidi}
      />,
    );
    expect(container.querySelector(".folder-view__head")).toBeNull();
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

  describe("the Edit button", () => {
    function openEdit(saves: SavedSong[], thumbnails: Record<string, string>, folders: SongFolder[], name: string) {
      const handlers = panel(saves, thumbnails, folders);
      fireEvent.click(screen.getByRole("button", { name }));
      fireEvent.click(screen.getByRole("button", { name: "Edit" }));
      const modal = document.querySelector(".modal") as HTMLElement;
      return { ...handlers, modal, inModal: within(modal) };
    }

    const MOON = [folder("s1", "Moonlight.mid", "C:\\midi\\Moonlight.mid")];

    it("is the settings gear icon with no text, still named Edit", () => {
      panel(SAVES, {}, MOON);
      fireEvent.click(screen.getByRole("button", { name: "Moonlight.mid, 2 saves" }));
      const button = screen.getByRole("button", { name: "Edit" });
      expect(button.textContent).toBe("");
      expect(button.querySelector("svg")).not.toBeNull();
      expect(button.getAttribute("title")).toBe("Edit");
    });

    it("opens an edit dialog instead of asking for a picture straight away", () => {
      const { onChangeImage, modal } = openEdit(SAVES, {}, MOON, "Moonlight.mid, 2 saves");
      expect(modal.querySelector(".modal__title")?.textContent).toBe("Edit folder");
      expect(onChangeImage).not.toHaveBeenCalled();
    });

    it("shows the folder's name, MIDI location and thumbnail", () => {
      const { inModal, modal } = openEdit(SAVES, { s1: "data:image/png;base64,AAA" }, MOON, "Moonlight.mid, 2 saves");
      expect((inModal.getByLabelText("Name") as HTMLInputElement).value).toBe("Moonlight.mid");
      expect((inModal.getByLabelText("MIDI location") as HTMLInputElement).value).toBe("C:\\midi\\Moonlight.mid");
      expect(modal.querySelector("img")?.getAttribute("src")).toBe("data:image/png;base64,AAA");
    });

    it("Change picture asks to change that song's picture", () => {
      const { inModal, onChangeImage } = openEdit(SAVES, {}, MOON, "Moonlight.mid, 2 saves");
      fireEvent.click(inModal.getByRole("button", { name: "Change picture" }));
      expect(onChangeImage).toHaveBeenCalledWith("s1");
    });

    it("Remove picture asks to remove that song's picture, and is missing when it has none", () => {
      const { inModal, onRemoveImage } = openEdit(SAVES, { s1: "data:image/png;base64,AAA" }, MOON, "Moonlight.mid, 2 saves");
      fireEvent.click(inModal.getByRole("button", { name: "Remove picture" }));
      expect(onRemoveImage).toHaveBeenCalledWith("s1");
    });

    it("has no Remove picture button for a song without a picture", () => {
      const { inModal } = openEdit(SAVES, {}, MOON, "Moonlight.mid, 2 saves");
      expect(inModal.queryByRole("button", { name: "Remove picture" })).toBeNull();
    });

    it("Browse asks to replace that folder's MIDI", () => {
      const { inModal, onReplaceMidi } = openEdit(SAVES, {}, MOON, "Moonlight.mid, 2 saves");
      fireEvent.click(inModal.getByRole("button", { name: "Browse" }));
      expect(onReplaceMidi).toHaveBeenCalledWith("s1");
    });

    it("Save with a new name renames that folder and closes the dialog", async () => {
      const { inModal, onRenameFolder } = openEdit(SAVES, {}, MOON, "Moonlight.mid, 2 saves");
      fireEvent.change(inModal.getByLabelText("Name"), { target: { value: "Sonata" } });
      fireEvent.click(inModal.getByRole("button", { name: "Save" }));
      await waitFor(() => expect(document.querySelector(".modal")).toBeNull());
      expect(onRenameFolder).toHaveBeenCalledWith("s1", "Sonata");
    });

    it("a refused name keeps the dialog open with the reason", async () => {
      const { inModal, onRenameFolder } = openEdit(SAVES, {}, MOON, "Moonlight.mid, 2 saves");
      onRenameFolder.mockResolvedValue("That name is already used.");
      fireEvent.change(inModal.getByLabelText("Name"), { target: { value: "Etude" } });
      fireEvent.click(inModal.getByRole("button", { name: "Save" }));
      expect(await screen.findByText("That name is already used.")).toBeTruthy();
      expect(document.querySelector(".modal")).not.toBeNull();
    });

    it("Cancel closes the dialog and renames nothing", () => {
      const { inModal, onRenameFolder } = openEdit(SAVES, {}, MOON, "Moonlight.mid, 2 saves");
      fireEvent.click(inModal.getByRole("button", { name: "Cancel" }));
      expect(document.querySelector(".modal")).toBeNull();
      expect(onRenameFolder).not.toHaveBeenCalled();
    });

    it("works for an empty folder that has no MIDI yet", () => {
      const { inModal } = openEdit([], {}, [folder("f1", "New folder", null)], "New folder, 0 saves");
      expect((inModal.getByLabelText("MIDI location") as HTMLInputElement).value).toBe("");
      expect((inModal.getByLabelText("Name") as HTMLInputElement).value).toBe("New folder");
    });

    it("the dialog is closed again when the folder is left", () => {
      openEdit(SAVES, {}, MOON, "Moonlight.mid, 2 saves");
      fireEvent.click(screen.getByTitle("Back to folders"));
      fireEvent.click(screen.getByRole("button", { name: "Moonlight.mid, 2 saves" }));
      expect(document.querySelector(".modal")).toBeNull();
    });
  });

  it("the folder thumbnail has no change picture button, with or without a picture", () => {
    const { container, unmount } = panel(SAVES, { s1: "data:image/png;base64,AAA" });
    fireEvent.click(screen.getByRole("button", { name: "Moonlight, 2 saves" }));
    expect(container.querySelector(".folder-view__image")!.querySelector("button")).toBeNull();
    expect(screen.queryByRole("button", { name: "Change picture" })).toBeNull();
    unmount();
    const plain = panel(SAVES);
    fireEvent.click(screen.getByRole("button", { name: "Moonlight, 2 saves" }));
    expect(plain.container.querySelector(".folder-view__image")!.querySelector("button")).toBeNull();
  });

  describe("the More info button", () => {
    function openInfo(saves: SavedSong[], folders: SongFolder[], name: string, thumbnails: Record<string, string> = {}) {
      panel(saves, thumbnails, folders);
      fireEvent.click(screen.getByRole("button", { name }));
      fireEvent.click(screen.getByRole("button", { name: "More info" }));
      return document.querySelector(".modal") as HTMLElement;
    }

    function infoValue(label: string): string {
      const row = within(document.querySelector(".modal") as HTMLElement).getByText(label).closest(".folder-info__row")!;
      return row.querySelector(".folder-info__value")!.textContent ?? "";
    }

    const MOON = [folder("s1", "Moonlight.mid", "C:\\midi\\Moonlight.mid")];

    it("opens the folder's information", () => {
      const modal = openInfo(SAVES, MOON, "Moonlight.mid, 2 saves");
      expect(modal.querySelector(".modal__title")?.textContent).toBe("Folder info");
      expect(infoValue("Name")).toBe("Moonlight.mid");
      expect(infoValue("MIDI location")).toBe("C:\\midi\\Moonlight.mid");
      expect(infoValue("Folder ID")).toBe("s1");
      expect(infoValue("Saves")).toBe("2 saves");
    });

    it("shows the time of the most recent save as the last used time", () => {
      openInfo([save("one", "s1", "Moonlight")], MOON, "Moonlight.mid, 1 save");
      expect(infoValue("Last used")).toBe("10:00");
    });

    it("does not list or name the saves", () => {
      const modal = openInfo(SAVES, MOON, "Moonlight.mid, 2 saves");
      expect(within(modal).queryByText("one")).toBeNull();
      expect(within(modal).queryByText("three")).toBeNull();
      expect(modal.textContent).not.toContain("C:\\saves");
    });

    it("shows the folder's thumbnail", () => {
      const modal = openInfo(SAVES, MOON, "Moonlight.mid, 2 saves", { s1: "data:image/png;base64,AAA" });
      expect(modal.querySelector("img")?.getAttribute("src")).toBe("data:image/png;base64,AAA");
    });

    it("is enabled for an empty folder and shows it has no saves and no MIDI", () => {
      openInfo([], [folder("f1", "New folder", null)], "New folder, 0 saves");
      expect((screen.getByRole("button", { name: "More info" }) as HTMLButtonElement).disabled).toBe(false);
      expect(infoValue("Saves")).toBe("0 saves");
      expect(infoValue("Last used")).toBe("Never");
      expect(infoValue("MIDI location")).toBe("None");
    });

    it("Close closes it", () => {
      openInfo(SAVES, MOON, "Moonlight.mid, 2 saves");
      fireEvent.click(within(document.querySelector(".modal") as HTMLElement).getByRole("button", { name: "Close" }));
      expect(document.querySelector(".modal")).toBeNull();
    });

    it("is closed again when the folder is left", () => {
      openInfo(SAVES, MOON, "Moonlight.mid, 2 saves");
      fireEvent.click(screen.getByTitle("Back to folders"));
      fireEvent.click(screen.getByRole("button", { name: "Moonlight.mid, 2 saves" }));
      expect(document.querySelector(".modal")).toBeNull();
    });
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
