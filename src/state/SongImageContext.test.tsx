import { act, renderHook, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SongImageProvider, useSongImage } from "./SongImageContext";

const MIDI = "/music/song.mid";
const IMAGE_URL = "data:image/png;base64,AAEC";
const SOURCE_URL = "data:image/jpeg;base64,SOURCE";
const CROPPED_URL = "data:image/png;base64,CROPPED";

const tauriMocks = vi.hoisted(() => ({
  isTauri: vi.fn(() => true),
  getSongThumbnail: vi.fn<(midiPath: string) => Promise<string | null>>(),
  readImageDataUrl: vi.fn<(path: string) => Promise<string>>(),
  setSongThumbnailFromPngDataUrlForMidi: vi.fn<(midiPath: string, dataUrl: string) => Promise<string | null>>(),
}));
vi.mock("../dialogs/ThumbnailCropDialog", () => ({
  ThumbnailCropDialog: (props: { source: string; onConfirm: (url: string) => void; onCancel: () => void }) => (
    <div data-testid="crop-dialog" data-source={props.source}>
      <button onClick={() => props.onConfirm(CROPPED_URL)}>confirm crop</button>
      <button onClick={props.onCancel}>cancel crop</button>
    </div>
  ),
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
  tauriMocks.readImageDataUrl.mockReset().mockResolvedValue(SOURCE_URL);
  tauriMocks.setSongThumbnailFromPngDataUrlForMidi.mockReset();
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
  async function pick(result: { current: { choose: () => Promise<void> } }, path = "/pics/cover.png") {
    dialogMocks.open.mockResolvedValue(path);
    await act(async () => result.current.choose());
  }

  it("opens the picker for images and shows the crop dialog with the picked picture", async () => {
    const { result } = mount();
    await waitFor(() => expect(tauriMocks.getSongThumbnail).toHaveBeenCalled());
    await pick(result);
    expect(tauriMocks.readImageDataUrl).toHaveBeenCalledWith("/pics/cover.png");
    expect(screen.getByTestId("crop-dialog").dataset.source).toBe(SOURCE_URL);
    expect(dialogMocks.open.mock.calls[0][0]).toMatchObject({ multiple: false });
    expect(JSON.stringify(dialogMocks.open.mock.calls[0][0])).toContain("png");
    expect(tauriMocks.setSongThumbnailFromPngDataUrlForMidi).not.toHaveBeenCalled();
  });

  it("saves the confirmed crop for the MIDI path, shows it and closes the dialog", async () => {
    tauriMocks.setSongThumbnailFromPngDataUrlForMidi.mockResolvedValue(IMAGE_URL);
    const { result } = mount();
    await waitFor(() => expect(tauriMocks.getSongThumbnail).toHaveBeenCalled());
    await pick(result);
    await act(async () => screen.getByText("confirm crop").click());
    expect(tauriMocks.setSongThumbnailFromPngDataUrlForMidi).toHaveBeenCalledWith(MIDI, CROPPED_URL);
    await waitFor(() => expect(result.current.image).toBe(IMAGE_URL));
    expect(screen.queryByTestId("crop-dialog")).toBeNull();
  });

  it("changes nothing when the picker is cancelled", async () => {
    dialogMocks.open.mockResolvedValue(null);
    const { result } = mount();
    await waitFor(() => expect(tauriMocks.getSongThumbnail).toHaveBeenCalled());
    await act(async () => result.current.choose());
    expect(tauriMocks.readImageDataUrl).not.toHaveBeenCalled();
    expect(screen.queryByTestId("crop-dialog")).toBeNull();
  });

  it("ignores a picker answer that is not a single path", async () => {
    dialogMocks.open.mockResolvedValue(["/a.png", "/b.png"] as unknown as string);
    const { result } = mount();
    await waitFor(() => expect(tauriMocks.getSongThumbnail).toHaveBeenCalled());
    await act(async () => result.current.choose());
    expect(tauriMocks.readImageDataUrl).not.toHaveBeenCalled();
  });

  it("changes nothing when the crop is cancelled", async () => {
    const { result } = mount();
    await waitFor(() => expect(tauriMocks.getSongThumbnail).toHaveBeenCalled());
    await pick(result);
    await act(async () => screen.getByText("cancel crop").click());
    expect(screen.queryByTestId("crop-dialog")).toBeNull();
    expect(tauriMocks.setSongThumbnailFromPngDataUrlForMidi).not.toHaveBeenCalled();
  });

  it("reports why when the picture cannot be read and shows no crop dialog", async () => {
    tauriMocks.readImageDataUrl.mockRejectedValue("That file is not a supported image.");
    const { result } = mount();
    await waitFor(() => expect(tauriMocks.getSongThumbnail).toHaveBeenCalled());
    await pick(result, "/pics/notes.txt");
    expect(result.current.error).toBe("Could not change the song image: That file is not a supported image.");
    expect(screen.queryByTestId("crop-dialog")).toBeNull();
    act(() => result.current.dismissError());
    expect(result.current.error).toBeNull();
  });

  it("keeps the current image and reports the reason when saving the crop fails", async () => {
    tauriMocks.getSongThumbnail.mockResolvedValue(IMAGE_URL);
    tauriMocks.setSongThumbnailFromPngDataUrlForMidi.mockRejectedValue("That picture is not a PNG.");
    const { result } = mount();
    await waitFor(() => expect(result.current.image).toBe(IMAGE_URL));
    await pick(result);
    await act(async () => screen.getByText("confirm crop").click());
    expect(result.current.image).toBe(IMAGE_URL);
    expect(result.current.error).toBe("Could not change the song image: That picture is not a PNG.");
  });

  it("does not apply a result that arrives after the song changed", async () => {
    let resolveSet: (v: string | null) => void = () => {};
    tauriMocks.setSongThumbnailFromPngDataUrlForMidi.mockImplementation(() => new Promise((resolve) => { resolveSet = resolve; }));
    const { result, rerender } = mount();
    await waitFor(() => expect(tauriMocks.getSongThumbnail).toHaveBeenCalled());
    await pick(result);
    await act(async () => screen.getByText("confirm crop").click());
    await waitFor(() => expect(tauriMocks.setSongThumbnailFromPngDataUrlForMidi).toHaveBeenCalled());
    engine.midiFilePath = "/music/other.mid";
    rerender();
    await act(async () => resolveSet(IMAGE_URL));
    expect(result.current.image).toBeNull();
  });

  it("drops an open crop dialog when the song changes", async () => {
    const { result, rerender } = mount();
    await waitFor(() => expect(tauriMocks.getSongThumbnail).toHaveBeenCalled());
    await pick(result);
    engine.midiFilePath = "/music/other.mid";
    rerender();
    await waitFor(() => expect(screen.queryByTestId("crop-dialog")).toBeNull());
  });
});

describe("SongImageProvider", () => {
  it("only offers choosing an image: removing one is done from the folder's Edit dialog", () => {
    const { result } = mount();
    expect("remove" in result.current).toBe(false);
  });
});
