import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SongFolder } from "../../lib/tauri";
import { SavedSongsPanel } from "./SavedSongsPanel";

const ROW_HEIGHT = 100;
const VIEWPORT = 400;
const TOTAL = 300;
const ROWS_PER_VIEWPORT = VIEWPORT / ROW_HEIGHT;

let resize: () => void = () => {};

beforeEach(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(callback: () => void) {
        resize = callback;
      }
      observe() {}
      disconnect() {}
    },
  );
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockImplementation(function (this: HTMLElement) {
    return this.classList.contains("folders-view__pages") ? VIEWPORT : 0;
  });
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(ROW_HEIGHT);
  const real = window.getComputedStyle.bind(window);
  vi.spyOn(window, "getComputedStyle").mockImplementation((element) => {
    if (!element.classList.contains("saved-songs__folders")) return real(element);
    return { gridTemplateColumns: "400px", rowGap: "0px" } as CSSStyleDeclaration;
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function name(index: number): string {
  return `Song ${String(index + 1).padStart(3, "0")}`;
}

const FOLDERS: SongFolder[] = Array.from({ length: TOTAL }, (_, i) => ({ song_id: name(i), name: name(i), midi_path: null, source: "midi" as const }));

function panel() {
  const noop = vi.fn();
  const view = render(
    <SavedSongsPanel
      saves={[]}
      thumbnails={{}}
      folders={FOLDERS}
      onAddMidi={noop}
      onRenameFolder={vi.fn().mockResolvedValue(null)}
      onReplaceMidi={noop}
      onLoadMidi={noop}
      onRefresh={noop}
      onOpenAll={noop}
      onChangeImage={noop}
      onRemoveImage={noop}
      onLoad={noop}
      onLoadAndEdit={noop}
      onRename={noop}
      onDelete={noop}
    />,
  );
  return view;
}

function area(container: HTMLElement): HTMLElement {
  return container.querySelector(".folders-view__pages") as HTMLElement;
}

function rowNames(container: HTMLElement): string[] {
  return [...container.querySelectorAll(".folder-row[aria-label] .folder-row__name")].map((n) => n.textContent ?? "");
}

function scrollTo(container: HTMLElement, top: number) {
  const el = area(container);
  el.scrollTop = top;
  fireEvent.scroll(el);
}

describe("SavedSongsPanel list scrolls continuously", () => {
  it("has no page controls, however many folders there are", () => {
    panel();
    expect(screen.queryByRole("navigation", { name: "Pages" })).toBeNull();
  });

  it("makes the area a scroller", () => {
    const { container } = panel();
    expect(area(container).classList.contains("folders-view__pages--scroll")).toBe(true);
  });

  it("only draws the rows near the viewport, starting with the first", () => {
    const { container } = panel();
    const shown = rowNames(container);
    expect(shown.length).toBeGreaterThanOrEqual(ROWS_PER_VIEWPORT);
    expect(shown.length).toBeLessThan(TOTAL / 2);
    expect(shown[0]).toBe(name(0));
  });

  it("draws later rows, and drops earlier ones, after scrolling", () => {
    const { container } = panel();
    scrollTo(container, ROW_HEIGHT * 150);
    const shown = rowNames(container);
    expect(shown).toContain(name(150));
    expect(shown).not.toContain(name(0));
    expect(shown.length).toBeLessThan(TOTAL / 2);
  });

  it("keeps the rows numbered by their place in the whole list", () => {
    const { container } = panel();
    scrollTo(container, ROW_HEIGHT * 150);
    const rows = [...container.querySelectorAll(".folder-row[aria-label]")];
    const target = rows.find((r) => r.querySelector(".folder-row__name")?.textContent === name(150));
    expect(target?.querySelector(".folder-row__number")?.textContent).toBe("151");
  });

  it("spaces out the rows that are not drawn so the scroll bar covers the whole list", () => {
    const { container } = panel();
    scrollTo(container, ROW_HEIGHT * 150);
    const spacers = [...container.querySelectorAll(".saved-songs__spacer")] as HTMLElement[];
    expect(spacers).toHaveLength(2);
    const [top, bottom] = spacers.map((s) => Number.parseFloat(s.style.height));
    const drawn = rowNames(container).length;
    expect((top + bottom + drawn * ROW_HEIGHT) / ROW_HEIGHT).toBeGreaterThanOrEqual(TOTAL - 1);
  });

  it("keeps View All first and Add last wherever the list is scrolled to", () => {
    const { container } = panel();
    scrollTo(container, ROW_HEIGHT * 150);
    const children = [...container.querySelectorAll(".saved-songs__folders > *")];
    expect(children[0].getAttribute("aria-label")).toBe("All saves");
    expect(children[children.length - 1].getAttribute("aria-label")).toBe("Add MIDI files");
  });

  it("opens the right folder from a row far down the list", () => {
    const { container } = panel();
    scrollTo(container, ROW_HEIGHT * 150);
    fireEvent.click(screen.getByRole("button", { name: `${name(150)}, 0 saves` }));
    expect(screen.getByRole("button", { name: "Back to folders" })).toBeTruthy();
  });

  it("shows the matches from the top when a search leaves fewer rows than the scroll position", () => {
    const { container } = panel();
    scrollTo(container, ROW_HEIGHT * 250);
    fireEvent.change(screen.getByRole("textbox", { name: "Search" }), { target: { value: "Song 002" } });
    expect(rowNames(container)).toEqual([name(1)]);
  });

  it("redraws when the area is resized taller", () => {
    const { container } = panel();
    const before = rowNames(container).length;
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockImplementation(function (this: HTMLElement) {
      return this.classList.contains("folders-view__pages") ? VIEWPORT * 2 : 0;
    });
    act(() => resize());
    expect(rowNames(container).length).toBeGreaterThan(before);
  });

  it("does not turn pages with the Page keys", () => {
    panel();
    expect(fireEvent.keyDown(window, { key: "PageDown" })).toBe(true);
  });
});
