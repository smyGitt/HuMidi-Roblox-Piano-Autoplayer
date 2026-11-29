import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HeaderGlass } from "./HeaderGlass";

const IMAGE_URL = "data:image/png;base64,AAEC";
const HOST_TOP = 10;
const HEADER_BOTTOM = 66;
const TABS_BOTTOM = 101;

const songImage = vi.hoisted(() => ({ image: null as string | null }));
vi.mock("../state/SongImageContext", () => ({ useSongImage: () => songImage }));

const observers = vi.hoisted(() => ({
  resize: [] as { callback: () => void; observe: ReturnType<typeof vi.fn>; disconnect: ReturnType<typeof vi.fn> }[],
}));

function rect(top: number, bottom: number): DOMRect {
  return { top, bottom, left: 0, right: 0, width: 0, height: bottom - top, x: 0, y: top, toJSON: () => ({}) };
}

function Host({ withTabs }: { withTabs: boolean }) {
  return (
    <div className="host">
      <HeaderGlass />
      <div className="file-header" />
      {withTabs && <div className="tab-page__header" />}
    </div>
  );
}

function band(): HTMLElement | null {
  return document.querySelector(".header-glass");
}

beforeEach(() => {
  songImage.image = IMAGE_URL;
  observers.resize.length = 0;
  vi.stubGlobal(
    "ResizeObserver",
    class {
      callback: () => void;
      observe = vi.fn();
      disconnect = vi.fn();
      constructor(callback: () => void) {
        this.callback = callback;
        observers.resize.push(this);
      }
    },
  );
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    if (this.classList.contains("host")) return rect(HOST_TOP, TABS_BOTTOM + 500);
    if (this.classList.contains("file-header")) return rect(HOST_TOP, HEADER_BOTTOM);
    if (this.classList.contains("tab-page__header")) return rect(HEADER_BOTTOM, TABS_BOTTOM);
    return rect(0, 0);
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("HeaderGlass", () => {
  it("renders nothing without an image", () => {
    songImage.image = null;
    render(<Host withTabs />);
    expect(band()).toBeNull();
  });

  it("renders the blurred cover and the glass layer for the image", () => {
    render(<Host withTabs={false} />);
    const cover = document.querySelector(".header-glass__cover") as HTMLElement;
    expect(cover.style.backgroundImage).toContain(IMAGE_URL);
    expect(document.querySelector(".header-glass__glass")).not.toBeNull();
    expect(band()!.getAttribute("aria-hidden")).toBe("true");
  });

  it("is as tall as the file header when the page has no tab row", () => {
    render(<Host withTabs={false} />);
    expect(band()!.style.height).toBe(`${HEADER_BOTTOM - HOST_TOP}px`);
  });

  it("reaches down to the bottom of the tab row when the page has one", () => {
    render(<Host withTabs />);
    expect(band()!.style.height).toBe(`${TABS_BOTTOM - HOST_TOP}px`);
  });

  it("grows when a tab row appears later, for example after switching page", async () => {
    const { rerender } = render(<Host withTabs={false} />);
    expect(band()!.style.height).toBe(`${HEADER_BOTTOM - HOST_TOP}px`);
    rerender(<Host withTabs />);
    await act(async () => {
      await Promise.resolve();
    });
    expect(band()!.style.height).toBe(`${TABS_BOTTOM - HOST_TOP}px`);
  });

  it("measures again when the host is resized", () => {
    render(<Host withTabs />);
    const getRect = vi.mocked(Element.prototype.getBoundingClientRect);
    getRect.mockImplementation(function (this: Element) {
      if (this.classList.contains("host")) return rect(HOST_TOP, TABS_BOTTOM + 500);
      if (this.classList.contains("tab-page__header")) return rect(HEADER_BOTTOM, TABS_BOTTOM + 20);
      return rect(HOST_TOP, HEADER_BOTTOM);
    });
    act(() => observers.resize[0].callback());
    expect(band()!.style.height).toBe(`${TABS_BOTTOM + 20 - HOST_TOP}px`);
  });

  it("watches its host and stops when it unmounts", () => {
    const { unmount } = render(<Host withTabs />);
    expect(observers.resize[0].observe).toHaveBeenCalledWith(document.querySelector(".host"));
    unmount();
    expect(observers.resize[0].disconnect).toHaveBeenCalled();
  });

  it("still measures where ResizeObserver does not exist", () => {
    vi.stubGlobal("ResizeObserver", undefined);
    render(<Host withTabs />);
    expect(band()!.style.height).toBe(`${TABS_BOTTOM - HOST_TOP}px`);
  });

  it("is never taller than zero when nothing can be measured", () => {
    vi.mocked(Element.prototype.getBoundingClientRect).mockImplementation(() => rect(0, 0));
    render(
      <div className="host">
        <HeaderGlass />
      </div>,
    );
    expect(band()!.style.height).toBe("0px");
  });
});
