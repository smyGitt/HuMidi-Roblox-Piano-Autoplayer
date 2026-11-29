import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SongImageProvider, useSongImage } from "./SongImageContext";

const MIDI = "/music/song.mid";
const IMAGE_URL = "data:image/png;base64,AAEC";

const tauriMocks = vi.hoisted(() => ({
  isTauri: vi.fn(() => true),
  getSongThumbnail: vi.fn<(midiPath: string) => Promise<string | null>>(),
  setSongThumbnail: vi.fn<(midiPath: string, imagePath: string | null) => Promise<string | null>>(),
}));
vi.mock("../lib/tauri", () => tauriMocks);

const dialogMocks = vi.hoisted(() => ({ open: vi.fn<(options: unknown) => Promise<string | null>>() }));
vi.mock("@tauri-apps/plugin-dialog", () => dialogMocks);

const engine = vi.hoisted(() => ({ midiFilePath: "/music/song.mid" }));
vi.mock("./PlaybackEngineContext", () => ({ usePlaybackEngine: () => engine }));

function wrapper({ children }: { children: ReactNode }) {
  return <SongImageProvider>{children}</SongImageProvider>;
}

function mount() {
  return renderHook(() => useSongImage(), { wrapper });
}

beforeEach(() => {
  tauriMocks.isTauri.mockReturnValue(true);
  tauriMocks.getSongThumbnail.mockReset().mockResolvedValue(null);
  tauriMocks.setSongThumbnail.mockReset();
  dialogMocks.open.mockReset();
  engine.midiFilePath = MIDI;
});

describe("useSongImage", () => {
  it("throws outside the provider", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => renderHook(() => useSongImage())).toThrow("useSongImage must be used within SongImageProvider");
    spy.mockRestore();
  });
});

describe("SongImageProvider loading", () => {
  it("has no image when the song has no thumbnail", async () => {
    const { result } = mount();
    await waitFor(() => expect(tauriMocks.getSongThumbnail).toHaveBeenCalledWith(MIDI));
    expect(result.current.image).toBeNull();
    expect(result.current.canChoose).toBe(true);
  });

  it("has the thumbnail of the loaded song", async () => {
    tauriMocks.getSongThumbnail.mockResolvedValue(IMAGE_URL);
    const { result } = mount();
    await waitFor(() => expect(result.current.image).toBe(IMAGE_URL));
  });

  it("has no image when loading the thumbnail fails", async () => {
    tauriMocks.getSongThumbnail.mockRejectedValue("backend said no");
    const { result } = mount();
    await waitFor(() => expect(tauriMocks.getSongThumbnail).toHaveBeenCalled());
    await act(async () => {});
    expect(result.current.image).toBeNull();
    expect(result.current.error).toBeNull();
  });

  it("asks for nothing and cannot choose outside the desktop app", async () => {
    tauriMocks.isTauri.mockReturnValue(false);
    const { result } = mount();
    await act(async () => {});
    expect(tauriMocks.getSongThumbnail).not.toHaveBeenCalled();
    expect(result.current.canChoose).toBe(false);
  });

  it("asks for nothing and cannot choose with no song loaded", async () => {
    engine.midiFilePath = "";
    const { result } = mount();
    await act(async () => {});
    expect(tauriMocks.getSongThumbnail).not.toHaveBeenCalled();
    expect(result.current.canChoose).toBe(false);
  });

  it("asks for the new song's thumbnail and drops the old image first", async () => {
    tauriMocks.getSongThumbnail.mockResolvedValueOnce(IMAGE_URL).mockResolvedValueOnce(null);
    const { result, rerender } = mount();
    await waitFor(() => expect(result.current.image).toBe(IMAGE_URL));
    engine.midiFilePath = "/music/other.mid";
    rerender();
    await waitFor(() => expect(tauriMocks.getSongThumbnail).toHaveBeenLastCalledWith("/music/other.mid"));
    await waitFor(() => expect(result.current.image).toBeNull());
  });

  it("ignores a slow answer for the previous song", async () => {
    let resolveFirst: (v: string | null) => void = () => {};
    tauriMocks.getSongThumbnail
      .mockImplementationOnce(() => new Promise((resolve) => { resolveFirst = resolve; }))
      .mockResolvedValueOnce(null);
    const { result, rerender } = mount();
    engine.midiFilePath = "/music/other.mid";
    rerender();
    await waitFor(() => expect(tauriMocks.getSongThumbnail).toHaveBeenCalledTimes(2));
    await act(async () => resolveFirst(IMAGE_URL));
    expect(result.current.image).toBeNull();
  });

  it("clearImage drops the image, for an image that fails to display", async () => {
    tauriMocks.getSongThumbnail.mockResolvedValue(IMAGE_URL);
    const { result } = mount();
    await waitFor(() => expect(result.current.image).toBe(IMAGE_URL));
    act(() => result.current.clearImage());
    expect(result.current.image).toBeNull();
  });
});

describe("SongImageProvider choosing", () => {
  it("sends the picked path with the MIDI path and shows the result", async () => {
    dialogMocks.open.mockResolvedValue("/pics/cover.png");
    tauriMocks.setSongThumbnail.mockResolvedValue(IMAGE_URL);
    const { result } = mount();
    await waitFor(() => expect(tauriMocks.getSongThumbnail).toHaveBeenCalled());
    await act(async () => result.current.choose());
    expect(tauriMocks.setSongThumbnail).toHaveBeenCalledWith(MIDI, "/pics/cover.png");
    expect(result.current.image).toBe(IMAGE_URL);
    expect(dialogMocks.open.mock.calls[0][0]).toMatchObject({ multiple: false });
    expect(JSON.stringify(dialogMocks.open.mock.calls[0][0])).toContain("png");
  });

  it("changes nothing when the picker is cancelled", async () => {
    dialogMocks.open.mockResolvedValue(null);
    const { result } = mount();
    await waitFor(() => expect(tauriMocks.getSongThumbnail).toHaveBeenCalled());
    await act(async () => result.current.choose());
    expect(tauriMocks.setSongThumbnail).not.toHaveBeenCalled();
  });

  it("keeps the current image and reports the reason when the image is rejected", async () => {
    tauriMocks.getSongThumbnail.mockResolvedValue(IMAGE_URL);
    dialogMocks.open.mockResolvedValue("/pics/notes.txt");
    tauriMocks.setSongThumbnail.mockRejectedValue("That file is not a supported image.");
    const { result } = mount();
    await waitFor(() => expect(result.current.image).toBe(IMAGE_URL));
    await act(async () => result.current.choose());
    expect(result.current.image).toBe(IMAGE_URL);
    expect(result.current.error).toBe("Could not change the song image: That file is not a supported image.");
    act(() => result.current.dismissError());
    expect(result.current.error).toBeNull();
  });

  it("does not apply a result that arrives after the song changed", async () => {
    let resolveSet: (v: string | null) => void = () => {};
    dialogMocks.open.mockResolvedValue("/pics/cover.png");
    tauriMocks.setSongThumbnail.mockImplementation(() => new Promise((resolve) => { resolveSet = resolve; }));
    const { result, rerender } = mount();
    await waitFor(() => expect(tauriMocks.getSongThumbnail).toHaveBeenCalled());
    let pending: Promise<void> = Promise.resolve();
    await act(async () => {
      pending = result.current.choose();
    });
    await waitFor(() => expect(tauriMocks.setSongThumbnail).toHaveBeenCalled());
    engine.midiFilePath = "/music/other.mid";
    rerender();
    await act(async () => {
      resolveSet(IMAGE_URL);
      await pending;
    });
    expect(result.current.image).toBeNull();
  });
});

describe("SongImageProvider removing", () => {
  it("clears the image", async () => {
    tauriMocks.getSongThumbnail.mockResolvedValue(IMAGE_URL);
    tauriMocks.setSongThumbnail.mockResolvedValue(null);
    const { result } = mount();
    await waitFor(() => expect(result.current.image).toBe(IMAGE_URL));
    await act(async () => result.current.remove());
    expect(tauriMocks.setSongThumbnail).toHaveBeenCalledWith(MIDI, null);
    expect(result.current.image).toBeNull();
  });

  it("keeps the image and reports the reason when removing fails", async () => {
    tauriMocks.getSongThumbnail.mockResolvedValue(IMAGE_URL);
    tauriMocks.setSongThumbnail.mockRejectedValue("locked");
    const { result } = mount();
    await waitFor(() => expect(result.current.image).toBe(IMAGE_URL));
    await act(async () => result.current.remove());
    expect(result.current.image).toBe(IMAGE_URL);
    expect(result.current.error).toBe("Could not change the song image: locked");
  });
});
