import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useScrollEnds } from "./useScrollEnds";

function strip(scrollLeft: number, clientWidth: number, scrollWidth: number) {
  const el = document.createElement("div");
  Object.defineProperty(el, "scrollLeft", { value: scrollLeft, writable: true, configurable: true });
  Object.defineProperty(el, "clientWidth", { value: clientWidth, configurable: true });
  Object.defineProperty(el, "scrollWidth", { value: scrollWidth, configurable: true });
  el.scrollBy = vi.fn();
  return el;
}

describe("useScrollEnds", () => {
  it("reports both ends as reached before anything is attached", () => {
    const { result } = renderHook(() => useScrollEnds(0));
    expect(result.current.atStart).toBe(true);
    expect(result.current.atEnd).toBe(true);
  });

  it("is at the start, not the end, of a strip wider than its box", () => {
    const { result } = renderHook(() => useScrollEnds(0));
    act(() => result.current.ref(strip(0, 400, 1000)));
    expect(result.current.atStart).toBe(true);
    expect(result.current.atEnd).toBe(false);
  });

  it("is at neither end in the middle", () => {
    const { result } = renderHook(() => useScrollEnds(0));
    act(() => result.current.ref(strip(300, 400, 1000)));
    expect(result.current.atStart).toBe(false);
    expect(result.current.atEnd).toBe(false);
  });

  it("is at the end, not the start, when scrolled all the way right", () => {
    const { result } = renderHook(() => useScrollEnds(0));
    act(() => result.current.ref(strip(600, 400, 1000)));
    expect(result.current.atStart).toBe(false);
    expect(result.current.atEnd).toBe(true);
  });

  it("treats a strip that fits its box as at both ends", () => {
    const { result } = renderHook(() => useScrollEnds(0));
    act(() => result.current.ref(strip(0, 400, 400)));
    expect(result.current.atStart).toBe(true);
    expect(result.current.atEnd).toBe(true);
  });

  it("treats a fractional pixel short of the end as the end", () => {
    const { result } = renderHook(() => useScrollEnds(0));
    act(() => result.current.ref(strip(599.5, 400, 1000)));
    expect(result.current.atEnd).toBe(true);
  });

  it("updates after a scroll", () => {
    const { result } = renderHook(() => useScrollEnds(0));
    const el = strip(0, 400, 1000);
    act(() => result.current.ref(el));
    el.scrollLeft = 600;
    act(() => result.current.onScroll());
    expect(result.current.atStart).toBe(false);
    expect(result.current.atEnd).toBe(true);
  });

  it("re-measures when the layout key changes", () => {
    const { result, rerender } = renderHook(({ key }) => useScrollEnds(key), { initialProps: { key: 1 } });
    const el = strip(0, 400, 400);
    act(() => result.current.ref(el));
    expect(result.current.atEnd).toBe(true);
    Object.defineProperty(el, "scrollWidth", { value: 1000, configurable: true });
    rerender({ key: 2 });
    expect(result.current.atEnd).toBe(false);
  });

  it("scrolls by one box width, smoothly, in either direction", () => {
    const { result } = renderHook(() => useScrollEnds(0));
    const el = strip(300, 400, 1000);
    act(() => result.current.ref(el));
    result.current.scrollPage(1);
    result.current.scrollPage(-1);
    expect(el.scrollBy).toHaveBeenNthCalledWith(1, { left: 400, behavior: "smooth" });
    expect(el.scrollBy).toHaveBeenNthCalledWith(2, { left: -400, behavior: "smooth" });
  });

  it("does nothing when asked to scroll with no strip attached", () => {
    const { result } = renderHook(() => useScrollEnds(0));
    expect(() => result.current.scrollPage(1)).not.toThrow();
  });

  it("stops observing when the strip is detached", () => {
    const { result } = renderHook(() => useScrollEnds(0));
    act(() => result.current.ref(strip(0, 400, 1000)));
    act(() => result.current.ref(null));
    expect(result.current.atStart).toBe(true);
    expect(result.current.atEnd).toBe(true);
  });
});
