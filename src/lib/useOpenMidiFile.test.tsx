import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useOpenMidiFile } from "./useOpenMidiFile";

const tauriMocks = vi.hoisted(() => ({ isTauri: vi.fn(() => true) }));
vi.mock("./tauri", () => tauriMocks);

const pickMock = vi.hoisted(() => ({ pickMidiFile: vi.fn<(onPicked: (name: string) => void) => void>() }));
vi.mock("./pickMidiFile", () => pickMock);

const engine = vi.hoisted(() => ({ openFileBrowser: vi.fn(), loadFile: vi.fn() }));
vi.mock("../state/PlaybackEngineContext", () => ({ usePlaybackEngine: () => engine }));

beforeEach(() => {
  tauriMocks.isTauri.mockReturnValue(true);
  pickMock.pickMidiFile.mockReset();
  engine.openFileBrowser.mockReset();
  engine.loadFile.mockReset();
});

describe("useOpenMidiFile", () => {
  it("opens the app's file browser in the desktop app", () => {
    const { result } = renderHook(() => useOpenMidiFile());
    result.current();
    expect(engine.openFileBrowser).toHaveBeenCalledTimes(1);
    expect(pickMock.pickMidiFile).not.toHaveBeenCalled();
  });

  it("uses the browser file picker outside the desktop app and loads the picked name", () => {
    tauriMocks.isTauri.mockReturnValue(false);
    const { result } = renderHook(() => useOpenMidiFile());
    result.current();
    expect(engine.openFileBrowser).not.toHaveBeenCalled();
    pickMock.pickMidiFile.mock.calls[0][0]("song.mid");
    expect(engine.loadFile).toHaveBeenCalledWith("song.mid", "song.mid");
  });
});
