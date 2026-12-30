import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DRAWER_CLOSE_DELAY_MS, ToolDrawer } from "./ToolDrawer";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("ToolDrawer", () => {
  it("opens on hover and closes only after the pointer has been away for the delay", () => {
    vi.useFakeTimers();
    const { container } = render(<ToolDrawer hidden={<button>a</button>}>b</ToolDrawer>);
    const drawer = container.firstElementChild as HTMLElement;
    const open = () => drawer.classList.contains("tool-drawer--open");
    expect(open()).toBe(false);

    act(() => void fireEvent.pointerEnter(drawer));
    expect(open()).toBe(true);
    act(() => void fireEvent.pointerLeave(drawer));
    act(() => void vi.advanceTimersByTime(DRAWER_CLOSE_DELAY_MS - 1));
    expect(open()).toBe(true);

    // Coming back cancels the close.
    act(() => void fireEvent.pointerEnter(drawer));
    act(() => void vi.advanceTimersByTime(DRAWER_CLOSE_DELAY_MS * 2));
    expect(open()).toBe(true);

    act(() => void fireEvent.pointerLeave(drawer));
    act(() => void vi.advanceTimersByTime(DRAWER_CLOSE_DELAY_MS));
    expect(open()).toBe(false);
  });
});
