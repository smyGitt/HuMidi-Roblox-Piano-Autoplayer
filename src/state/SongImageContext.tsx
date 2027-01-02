import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { getSongThumbnail, isTauri, readImageDataUrl, setSongThumbnailFromPngDataUrlForMidi } from "../lib/tauri";
import { ThumbnailCropDialog } from "../dialogs/ThumbnailCropDialog";
import { IMAGE_EXTENSIONS } from "../lib/imageExtensions";
import { usePlaybackEngine } from "./PlaybackEngineContext";

interface SongImageContextValue {
  image: string | null;
  error: string | null;
  canChoose: boolean;
  choose: () => Promise<void>;
  clearImage: () => void;
  dismissError: () => void;
}

const SongImageContext = createContext<SongImageContextValue | null>(null);

export function SongImageProvider({ children }: { children: ReactNode }) {
  const { midiFilePath } = usePlaybackEngine();
  const [image, setImage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cropSource, setCropSource] = useState<string | null>(null);
  const midiPathRef = useRef(midiFilePath);
  midiPathRef.current = midiFilePath;

  useEffect(() => {
    setImage(null);
    setCropSource(null);
    if (!isTauri() || !midiFilePath) return;
    let current = true;
    getSongThumbnail(midiFilePath)
      .then((url) => {
        if (current) setImage(url);
      })
      .catch(() => {
        if (current) setImage(null);
      });
    return () => {
      current = false;
    };
  }, [midiFilePath]);

  async function change(target: string, dataUrl: string) {
    try {
      const url = await setSongThumbnailFromPngDataUrlForMidi(target, dataUrl);
      if (midiPathRef.current === target) setImage(url);
    } catch (e) {
      setError(`Could not change the song image: ${String(e)}`);
    }
  }

  async function choose() {
    const picked = await openDialog({ multiple: false, filters: [{ name: "Images", extensions: IMAGE_EXTENSIONS }] });
    if (!picked || typeof picked !== "string") return;
    try {
      setCropSource(await readImageDataUrl(picked));
    } catch (e) {
      setError(`Could not change the song image: ${String(e)}`);
    }
  }

  function confirmCrop(dataUrl: string) {
    setCropSource(null);
    void change(midiPathRef.current, dataUrl);
  }

  const value: SongImageContextValue = {
    image,
    error,
    canChoose: isTauri() && midiFilePath !== "",
    choose,
    clearImage: () => setImage(null),
    dismissError: () => setError(null),
  };

  return (
    <SongImageContext.Provider value={value}>
      {children}
      {cropSource && (
        <ThumbnailCropDialog source={cropSource} onConfirm={confirmCrop} onCancel={() => setCropSource(null)} />
      )}
    </SongImageContext.Provider>
  );
}

export function useSongImage() {
  const ctx = useContext(SongImageContext);
  if (!ctx) throw new Error("useSongImage must be used within SongImageProvider");
  return ctx;
}
