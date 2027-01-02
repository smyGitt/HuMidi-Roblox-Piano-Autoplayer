import { useEffect, useState } from "react";
import { homeOf } from "../lib/playlist";
import { usePlaybackEngine } from "../state/PlaybackEngineContext";
import { usePlaylist } from "../state/PlaylistContext";

/** Each step enlarges with smoothing, which blurs without a costly CSS filter. */
const STEPS = [12, 48, 160, 320];

function soften(source: string): Promise<string | null> {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => {
      let from: CanvasImageSource = image;
      let last: HTMLCanvasElement | null = null;
      for (const size of STEPS) {
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = size;
        const context = canvas.getContext("2d");
        if (!context) return resolve(null);
        context.imageSmoothingQuality = "high";
        context.drawImage(from, 0, 0, size, size);
        from = last = canvas;
      }
      resolve(last?.toDataURL("image/jpeg", 0.9) ?? null);
    };
    image.onerror = () => resolve(null);
    image.src = source;
  });
}

/** The playing playlist's cover, blurred, dimmed and slowly turning behind everything. */
export function Backdrop() {
  const { playlists, selectedId } = usePlaylist();
  const engine = usePlaybackEngine();
  const home = homeOf(playlists, engine.midiFilePath) ?? playlists.find((p) => p.id === selectedId);
  const cover = home?.cover;
  const [soft, setSoft] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    if (!cover) return setSoft(null);
    void soften(cover).then((made) => !cancelled && setSoft(made));
    return () => {
      cancelled = true;
    };
  }, [cover]);
  if (!soft) return null;
  return (
    <div className="backdrop" aria-hidden>
      <img key={soft} src={soft} alt="" />
    </div>
  );
}
