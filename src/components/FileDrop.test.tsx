import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FileDrop } from "./FileDrop";
import { setDropTarget } from "../lib/dropTarget";

type Payload = { type: string; paths?: string[] };
let send: (payload: Payload) => void;
const loadFile = vi.fn();
const queueFiles = vi.fn();

vi.mock("@tauri-apps/api/webview", () => ({
  getCurrentWebview: () => ({
    onDragDropEvent: (handler: (e: { payload: Payload }) => void) => {
      send = (payload) => act(() => handler({ payload }));
      return Promise.resolve(() => {});
    },
  }),
}));
vi.mock("../lib/tauri", () => ({ isTauri: () => true }));
vi.mock("../state/LogContext", () => ({ useLog: () => ({ appendLog: vi.fn() }) }));
vi.mock("../state/PlaybackEngineContext", () => ({ usePlaybackEngine: () => ({ loadFile }) }));
vi.mock("../state/PlaylistContext", () => ({ usePlaylist: () => ({ queueFiles }) }));

describe("FileDrop", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("loads one file and queues several, ignoring other types", () => {
    render(<FileDrop />);
    send({ type: "enter", paths: ["/m/a.mid"] });
    expect(screen.getByText("Drop MIDI files to load")).toBeTruthy();
    send({ type: "drop", paths: ["/m/a.mid", "/m/notes.txt"] });
    expect(loadFile).toHaveBeenCalledWith("/m/a.mid", "a.mid");
    expect(screen.queryByText("Drop MIDI files to load")).toBeNull();
    send({ type: "drop", paths: ["/m/a.MID", "/m/b.midi"] });
    expect(queueFiles).toHaveBeenCalledWith(["/m/a.MID", "/m/b.midi"]);
  });

  it("hands the files to the page that takes drops", () => {
    const target = vi.fn(() => true);
    const remove = setDropTarget(target);
    render(<FileDrop />);
    send({ type: "drop", paths: ["/m/a.mid"] });
    expect(target).toHaveBeenCalledWith(["/m/a.mid"]);
    expect(loadFile).not.toHaveBeenCalled();
    remove();
  });
});
