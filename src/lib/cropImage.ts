export interface CropArea {
  x: number;
  y: number;
  width: number;
  height: number;
}

export const THUMBNAIL_OUTPUT_SIZE = 256;

function loadImage(source: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("That picture could not be opened."));
    image.src = source;
  });
}

export async function cropToPngDataUrl(source: string, area: CropArea): Promise<string> {
  const image = await loadImage(source);
  const x = Math.round(area.x);
  const y = Math.round(area.y);
  const size = Math.round(area.width);
  const output = Math.min(size, THUMBNAIL_OUTPUT_SIZE);
  const canvas = document.createElement("canvas");
  canvas.width = output;
  canvas.height = output;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Could not crop that picture.");
  context.drawImage(image, x, y, size, size, 0, 0, output, output);
  return canvas.toDataURL("image/png");
}
