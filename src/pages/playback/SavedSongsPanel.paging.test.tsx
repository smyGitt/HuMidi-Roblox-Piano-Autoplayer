import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SongFolder } from "../../lib/tauri";
import { SavedSongsPanel } from "./SavedSongsPanel";

const COLUMNS = 2;
const ITEM_HEIGHT = 100;
const TWO_ROWS = 200;
const THREE_ROWS = 300;

let areaHeight = TWO_ROWS;
let resize: () => void = () => {};
const disconnect = vi.fn();

beforeEach(() => {
  areaHeight = TWO_ROWS;
  disconnect.mockClear();
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(callback: () => void) {
        resize = callback;
      }
      observe() {}
      disconnect = disconnect;
    },
  );
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockImplementation(function (this: HTMLElement) {
    return this.classList.contains("folders-view__pages") ? areaHeight : 0;
  });
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(ITEM_HEIGHT);
  const real = window.getComputedStyle.bind(window);
  vi.spyOn(window, "getComputedStyle").mockImplementation((element) => {
    if (!element.classList.contains("saved-songs__folders")) return real(element);
    const list = element.classList.contains("saved-songs__folders--list");
    return { gridTemplateColumns: list ? "400px" : Array(COLUMNS).fill("200px").join(" "), rowGap: "0px" } as CSSStyleDeclaration;
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const NAMES = ["Aria", "Bolero", "Canon", "Dance", "Etude", "Fugue", "Gigue"];
const FOLDERS: SongFolder[] = NAMES.map((name) => ({ song_id: name, name, midi_path: null }));

function panel(folders: SongFolder[] = FOLDERS) {
  const noop = vi.fn();
  const props = {
    saves: [],
    thumbnails: {},
    onAddMidi: noop,
    onRenameFolder: vi.fn().mockResolvedValue(null),
    onReplaceMidi: noop,
    onLoadMidi: noop,
    onRefresh: noop,
    onOpenAll: noop,
    onChangeImage: noop,
    onRemoveImage: noop,
    onLoad: noop,
    onLoadAndEdit: noop,
    onRename: noop,
    onDelete: noop,
  };
  const view = render(<SavedSongsPanel {...props} folders={folders} />);
  return { ...view, show: (next: SongFolder[]) => view.rerender(<SavedSongsPanel {...props} folders={next} />) };
}

function shown(container: HTMLElement) {
  return [...container.querySelectorAll(".saved-songs__folders > button")].map((b) => b.getAttribute("title"));
}

const next = () => screen.getByRole("button", { name: "Next page" }) as HTMLButtonElement;
const previous = () => screen.getByRole("button", { name: "Previous page" }) as HTMLButtonElement;
const status = () => screen.getByRole("status").textContent;
const press = (key: string, target: Element | Window = window, init: KeyboardEventInit = {}) =>
  fireEvent.keyDown(target, { key, ...init });

describe("SavedSongsPanel pages", () => {
  it("shows only as many tiles as fit, with the page number", () => {
    const { container } = panel();
    expect(shown(container)).toEqual(["All saves", "Aria", "Bolero", "Canon"]);
    expect(status()).toBe("Page 1 of 3");
  });

  it("moves forward and back with the buttons and stops at both ends", () => {
    const { container } = panel();
    expect(previous().disabled).toBe(true);
    fireEvent.click(next());
    expect(shown(container)).toEqual(["Dance", "Etude", "Fugue", "Gigue"]);
    fireEvent.click(next());
    expect(shown(container)).toEqual(["Add MIDI files"]);
    expect(next().disabled).toBe(true);
    fireEvent.click(previous());
    expect(status()).toBe("Page 2 of 3");
  });

  it("has no page controls when everything fits", () => {
    const { container } = panel(FOLDERS.slice(0, 2));
    expect(shown(container)).toHaveLength(4);
    expect(screen.queryByRole("navigation", { name: "Pages" })).toBeNull();
  });

  it("shows more tiles when the window grows and keeps the first one on screen", () => {
    const { container } = panel();
    fireEvent.click(next());
    areaHeight = THREE_ROWS;
    act(() => resize());
    expect(shown(container)).toContain("Dance");
    expect(shown(container)).toHaveLength(6);
  });

  it("pages the list view by its own rows", () => {
    const { container } = panel();
    fireEvent.click(screen.getByRole("button", { name: "List view" }));
    expect(shown(container)).toHaveLength(2);
    expect(status()).toBe("Page 1 of 5");
  });

  it("goes back to the first page when the search changes", () => {
    const { container } = panel();
    fireEvent.click(next());
    fireEvent.change(screen.getByRole("textbox", { name: "Search" }), { target: { value: "e" } });
    expect(shown(container)[0]).toBe("All saves");
  });

  it("returns to the same page after opening a folder and going back", () => {
    panel();
    fireEvent.click(next());
    fireEvent.click(screen.getByRole("button", { name: "Etude, 0 saves" }));
    fireEvent.click(screen.getByRole("button", { name: "Back to folders" }));
    expect(status()).toBe("Page 2 of 3");
  });

  it("steps back when the last page disappears", () => {
    const { show } = panel();
    fireEvent.click(next());
    fireEvent.click(next());
    show(FOLDERS.slice(0, 5));
    expect(status()).toBe("Page 2 of 2");
  });

  it("stops watching the size when a folder is opened", () => {
    panel();
    fireEvent.click(screen.getByRole("button", { name: "Aria, 0 saves" }));
    expect(disconnect).toHaveBeenCalled();
  });
});

describe("SavedSongsPanel page keys", () => {
  it("turns pages with the arrow and Page keys", () => {
    panel();
    press("ArrowRight");
    expect(status()).toBe("Page 2 of 3");
    press("PageDown");
    expect(status()).toBe("Page 3 of 3");
    press("ArrowLeft");
    expect(status()).toBe("Page 2 of 3");
    press("PageUp");
    expect(status()).toBe("Page 1 of 3");
  });

  it("jumps to the ends with Home and End", () => {
    panel();
    press("End");
    expect(status()).toBe("Page 3 of 3");
    press("Home");
    expect(status()).toBe("Page 1 of 3");
  });

  it("stays put past either end", () => {
    panel();
    press("ArrowLeft");
    expect(status()).toBe("Page 1 of 3");
    press("End");
    press("ArrowRight");
    expect(status()).toBe("Page 3 of 3");
    press("ArrowLeft");
    expect(status()).toBe("Page 2 of 3");
  });

  it("leaves the keys to the search box", () => {
    panel();
    press("ArrowRight", screen.getByRole("textbox", { name: "Search" }));
    expect(status()).toBe("Page 1 of 3");
  });

  it("ignores keys held with a modifier", () => {
    panel();
    for (const modifier of ["ctrlKey", "altKey", "metaKey", "shiftKey"]) press("ArrowRight", window, { [modifier]: true });
    expect(status()).toBe("Page 1 of 3");
  });

  it("ignores keys while a dialog is open", () => {
    panel();
    const overlay = document.body.appendChild(document.createElement("div"));
    overlay.className = "modal-overlay";
    press("ArrowRight");
    overlay.remove();
    expect(status()).toBe("Page 1 of 3");
  });

  it("does not turn pages while a folder is open", () => {
    panel();
    fireEvent.click(screen.getByRole("button", { name: "Aria, 0 saves" }));
    press("ArrowRight");
    fireEvent.click(screen.getByRole("button", { name: "Back to folders" }));
    expect(status()).toBe("Page 1 of 3");
  });

  it("leaves other keys alone", () => {
    panel();
    expect(press("a")).toBe(true);
    expect(press("ArrowRight")).toBe(false);
  });
});
