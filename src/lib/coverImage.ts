import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { readCoverImage } from "./tauri";

const COVER_SIZE = 256;

/** Crops the middle square and shrinks it, so a large photo costs a few kilobytes. */
function shrink(source: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      const side = Math.min(image.naturalWidth, image.naturalHeight) || COVER_SIZE;
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = COVER_SIZE;
      const context = canvas.getContext("2d");
      if (!context) return reject(new Error("Cannot draw the picture"));
      context.drawImage(
        image,
        (image.naturalWidth - side) / 2,
        (image.naturalHeight - side) / 2,
        side,
        side,
        0,
        0,
        COVER_SIZE,
        COVER_SIZE,
      );
      resolve(canvas.toDataURL("image/jpeg", 0.85));
    };
    image.onerror = () => reject(new Error("That picture could not be opened"));
    image.src = source;
  });
}

/** Asks for a picture; null when the dialog is cancelled. */
export async function pickCover(): Promise<string | null> {
  const path = await openDialog({ filters: [{ name: "Image", extensions: ["png", "jpg", "jpeg", "webp", "gif", "svg"] }] });
  if (typeof path !== "string") return null;
  return shrink(await readCoverImage(path));
}
