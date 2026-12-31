import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LoadedParts } from "./LoadedParts";

const parts = [
  { name: "Piano", meta: "120 notes" },
  { name: "Bass", meta: "40 notes" },
];

function renderParts(overrides: Partial<Parameters<typeof LoadedParts>[0]> = {}) {
  const props = { parts, pedalCount: 7, onEditSelection: vi.fn(), editEnabled: true, ...overrides };
  const view = render(<LoadedParts {...props} />);
  return { ...view, props };
}

describe("LoadedParts", () => {
  it("titles itself LOADED PARTS and is a plain block, not the hover side panel", () => {
    const { container } = renderParts();
    expect(screen.getByText("LOADED PARTS")).toBeTruthy();
    expect(container.querySelector("aside")).toBeNull();
    expect(container.querySelector(".side-panel")).toBeNull();
  });

  it("lists every part in order, then the pedal with its event count", () => {
    const { container } = renderParts();
    const titles = [...container.querySelectorAll(".part-card__title")].map((el) => el.textContent);
    const metas = [...container.querySelectorAll(".part-card__meta")].map((el) => el.textContent);
    expect(titles).toEqual(["Piano", "Bass", "Pedal"]);
    expect(metas).toEqual(["120 notes", "40 notes", "7 events"]);
  });

  it("shows the smiley and No file loaded. instead of any card when there are no parts", () => {
    const { container } = renderParts({ parts: [] });
    expect(container.querySelector(".loaded-parts__empty svg")).not.toBeNull();
    expect(screen.getByText("No file loaded.")).toBeTruthy();
    expect(container.querySelector(".part-card")).toBeNull();
    expect(container.querySelector(".loaded-parts__cards")).toBeNull();
  });

  it("Edit Selection calls the handler when enabled", () => {
    const { props } = renderParts();
    fireEvent.click(screen.getByLabelText("Edit Selection"));
    expect(props.onEditSelection).toHaveBeenCalledTimes(1);
  });

  it("Edit Selection is disabled and silent when editing is not enabled", () => {
    const { props } = renderParts({ editEnabled: false });
    const button = screen.getByLabelText("Edit Selection") as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    fireEvent.click(button);
    expect(props.onEditSelection).not.toHaveBeenCalled();
  });
});

describe("LoadedParts horizontal scrolling", () => {
  const scrollBy = vi.fn();

  beforeEach(() => {
    scrollBy.mockReset();
    Element.prototype.scrollBy = scrollBy as unknown as typeof Element.prototype.scrollBy;
  });

  function cards(container: HTMLElement): HTMLElement {
    return container.querySelector(".loaded-parts__cards") as HTMLElement;
  }

  function measure(el: HTMLElement, sizes: { clientWidth: number; scrollWidth: number; scrollLeft: number }) {
    for (const [key, value] of Object.entries(sizes)) {
      Object.defineProperty(el, key, { configurable: true, value });
    }
    fireEvent.scroll(el);
  }

  it("puts the cards in a row between a left and a right arrow, drawn with filled Phosphor carets", () => {
    const { container } = renderParts();
    const strip = container.querySelector(".loaded-parts__strip") as HTMLElement;
    const left = screen.getByLabelText("Scroll parts left");
    const right = screen.getByLabelText("Scroll parts right");
    expect([...strip.children]).toEqual([left, cards(container), right]);
    expect(left.querySelector("svg")).not.toBeNull();
    expect(right.querySelector("svg")).not.toBeNull();
    expect(left.innerHTML).not.toBe(right.innerHTML);
  });

  it("shows no arrows in the empty state", () => {
    renderParts({ parts: [] });
    expect(screen.queryByLabelText("Scroll parts left")).toBeNull();
    expect(screen.queryByLabelText("Scroll parts right")).toBeNull();
  });

  it("disables both arrows while everything fits", () => {
    const { container } = renderParts();
    measure(cards(container), { clientWidth: 300, scrollWidth: 300, scrollLeft: 0 });
    expect((screen.getByLabelText("Scroll parts left") as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByLabelText("Scroll parts right") as HTMLButtonElement).disabled).toBe(true);
  });

  it("enables only the right arrow at the start of an overflowing list, and only the left one at the end", () => {
    const { container } = renderParts();
    measure(cards(container), { clientWidth: 300, scrollWidth: 900, scrollLeft: 0 });
    expect((screen.getByLabelText("Scroll parts left") as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByLabelText("Scroll parts right") as HTMLButtonElement).disabled).toBe(false);
    measure(cards(container), { clientWidth: 300, scrollWidth: 900, scrollLeft: 300 });
    expect((screen.getByLabelText("Scroll parts left") as HTMLButtonElement).disabled).toBe(false);
    expect((screen.getByLabelText("Scroll parts right") as HTMLButtonElement).disabled).toBe(false);
    measure(cards(container), { clientWidth: 300, scrollWidth: 900, scrollLeft: 600 });
    expect((screen.getByLabelText("Scroll parts left") as HTMLButtonElement).disabled).toBe(false);
    expect((screen.getByLabelText("Scroll parts right") as HTMLButtonElement).disabled).toBe(true);
  });

  it("each arrow scrolls the list by one visible width, smoothly, in its own direction", () => {
    const { container } = renderParts();
    measure(cards(container), { clientWidth: 300, scrollWidth: 900, scrollLeft: 300 });
    fireEvent.click(screen.getByLabelText("Scroll parts right"));
    expect(scrollBy).toHaveBeenLastCalledWith({ left: 300, behavior: "smooth" });
    fireEvent.click(screen.getByLabelText("Scroll parts left"));
    expect(scrollBy).toHaveBeenLastCalledWith({ left: -300, behavior: "smooth" });
    expect(scrollBy).toHaveBeenCalledTimes(2);
  });

  it("re-measures when the list is resized", () => {
    const observe = vi.fn();
    const disconnect = vi.fn();
    let callback: () => void = () => {};
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(cb: () => void) {
          callback = cb;
        }
        observe = observe;
        disconnect = disconnect;
      },
    );
    const { container, unmount } = renderParts();
    expect(observe).toHaveBeenCalledWith(cards(container));
    for (const [key, value] of Object.entries({ clientWidth: 300, scrollWidth: 900, scrollLeft: 0 })) {
      Object.defineProperty(cards(container), key, { configurable: true, value });
    }
    act(() => callback());
    expect((screen.getByLabelText("Scroll parts right") as HTMLButtonElement).disabled).toBe(false);
    unmount();
    expect(disconnect).toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});
