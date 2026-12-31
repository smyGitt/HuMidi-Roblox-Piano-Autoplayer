import { act, fireEvent, render } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Sidebar } from "./Sidebar";
import { LogProvider } from "../state/LogContext";

const tauriMocks = vi.hoisted(() => ({
  isTauri: vi.fn(() => false),
  getSaveDir: vi.fn(() => Promise.resolve("C:\\saves")),
  getSongThumbnails: vi.fn(() => Promise.resolve({})),
  listSaves: vi.fn(() => Promise.resolve([])),
  listSongFolders: vi.fn(() => Promise.resolve([])),
}));
vi.mock("../lib/tauri", async () => {
  const actual = await vi.importActual<typeof import("../lib/tauri")>("../lib/tauri");
  return { ...actual, ...tauriMocks };
});
vi.mock("../state/PlaybackEngineContext", () => ({
  usePlaybackEngine: () => ({ saveCount: 0, loadFile: vi.fn() }),
}));

const RECT = { left: 0, top: 0, right: 200, bottom: 600, width: 200, height: 600, x: 0, y: 0, toJSON: () => ({}) };

function renderSidebar(inert: boolean) {
  const view = render(
    <LogProvider>
      <Sidebar inert={inert} collapsed={false} onToggle={vi.fn()} onFromText={vi.fn()} selectedSongId={null} onSelectSong={vi.fn()} />
    </LogProvider>,
  );
  const aside = view.container.querySelector("aside") as HTMLElement;
  aside.getBoundingClientRect = () => RECT as DOMRect;
  return aside;
}

function movePointerOver() {
  act(() => {
    fireEvent.pointerMove(window, { clientX: 20, clientY: 20 });
  });
}

beforeEach(() => {
  tauriMocks.isTauri.mockReturnValue(false);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});

describe("Sidebar behind an overlay", () => {
  it("lights up when the pointer is over it", () => {
    const aside = renderSidebar(false);
    movePointerOver();
    expect(aside.classList.contains("sidebar--hovered")).toBe(true);
  });

  it("shows no hover and takes no focus while inert, even with the pointer over it", () => {
    const aside = renderSidebar(true);
    movePointerOver();
    expect(aside.classList.contains("sidebar--hovered")).toBe(false);
    expect(aside.hasAttribute("inert")).toBe(true);
  });
});
