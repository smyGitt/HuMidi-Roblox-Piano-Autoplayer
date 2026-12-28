import { afterEach, describe, expect, it, vi } from "vitest";
import { THUMBNAIL_OUTPUT_SIZE, cropToPngDataUrl } from "./cropImage";

const PNG_URL = "data:image/png;base64,CROPPED";
const SOURCE = "data:image/png;base64,SOURCE";

class LoadingImage {
  static fail = false;
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  set src(_value: string) {
    queueMicrotask(() => (LoadingImage.fail ? this.onerror?.() : this.onload?.()));
  }
}

function stubCanvas(hasContext = true) {
  const drawImage = vi.fn();
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
    hasContext ? ({ drawImage } as unknown as CanvasRenderingContext2D) : null,
  );
  const toDataURL = vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue(PNG_URL);
  return { drawImage, toDataURL };
}

describe("cropToPngDataUrl", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    LoadingImage.fail = false;
  });

  it("draws only the chosen area, scaled to the thumbnail size, and returns a png data url", async () => {
    vi.stubGlobal("Image", LoadingImage);
    const { drawImage, toDataURL } = stubCanvas();
    const url = await cropToPngDataUrl(SOURCE, { x: 10, y: 20, width: 600, height: 600 });
    expect(url).toBe(PNG_URL);
    expect(drawImage).toHaveBeenCalledWith(
      expect.any(LoadingImage),
      10,
      20,
      600,
      600,
      0,
      0,
      THUMBNAIL_OUTPUT_SIZE,
      THUMBNAIL_OUTPUT_SIZE,
    );
    expect(toDataURL).toHaveBeenCalledWith("image/png");
  });

  it("does not enlarge an area smaller than the thumbnail size", async () => {
    vi.stubGlobal("Image", LoadingImage);
    const { drawImage } = stubCanvas();
    const small = THUMBNAIL_OUTPUT_SIZE / 2;
    await cropToPngDataUrl(SOURCE, { x: 0, y: 0, width: small, height: small });
    expect(drawImage).toHaveBeenCalledWith(expect.any(LoadingImage), 0, 0, small, small, 0, 0, small, small);
  });

  it("rounds a fractional area to whole pixels", async () => {
    vi.stubGlobal("Image", LoadingImage);
    const { drawImage } = stubCanvas();
    await cropToPngDataUrl(SOURCE, { x: 10.4, y: 20.6, width: 100.5, height: 100.5 });
    expect(drawImage).toHaveBeenCalledWith(expect.any(LoadingImage), 10, 21, 101, 101, 0, 0, 101, 101);
  });

  it("rejects when the canvas cannot be drawn on", async () => {
    vi.stubGlobal("Image", LoadingImage);
    stubCanvas(false);
    await expect(cropToPngDataUrl(SOURCE, { x: 0, y: 0, width: 10, height: 10 })).rejects.toThrow(
      "Could not crop that picture.",
    );
  });

  it("rejects when the picture cannot be loaded", async () => {
    vi.stubGlobal("Image", LoadingImage);
    LoadingImage.fail = true;
    stubCanvas();
    await expect(cropToPngDataUrl(SOURCE, { x: 0, y: 0, width: 10, height: 10 })).rejects.toThrow(
      "That picture could not be opened.",
    );
  });
});
