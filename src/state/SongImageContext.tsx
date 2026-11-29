import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { getSongThumbnail, isTauri, setSongThumbnail } from "../lib/tauri";
import { IMAGE_EXTENSIONS } from "../lib/imageExtensions";
import { usePlaybackEngine } from "./PlaybackEngineContext";

interface SongImageContextValue {
  image: string | null;
  error: string | null;
  canChoose: boolean;
  choose: () => Promise<void>;
  remove: () => Promise<void>;
  clearImage: () => void;
  dismissError: () => void;
}

const SongImageContext = createContext<SongImageContextValue | null>(null);

export function SongImageProvider({ children }: { children: ReactNode }) {
  const { midiFilePath } = usePlaybackEngine();
  const [image, setImage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const midiPathRef = useRef(midiFilePath);
  midiPathRef.current = midiFilePath;

  useEffect(() => {
    setImage(null);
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

  async function change(target: string, imagePath: string | null) {
    try {
      const url = await setSongThumbnail(target, imagePath);
      if (midiPathRef.current === target) setImage(url);
    } catch (e) {
      setError(`Could not change the song image: ${String(e)}`);
    }
  }

  async function choose() {
    const target = midiPathRef.current;
    const picked = await openDialog({ multiple: false, filters: [{ name: "Images", extensions: IMAGE_EXTENSIONS }] });
    if (!picked || typeof picked !== "string") return;
    await change(target, picked);
  }

  const value: SongImageContextValue = {
    image,
    error,
    canChoose: isTauri() && midiFilePath !== "",
    choose,
    remove: () => change(midiPathRef.current, null),
    clearImage: () => setImage(null),
    dismissError: () => setError(null),
  };

  return <SongImageContext.Provider value={value}>{children}</SongImageContext.Provider>;
}

export function useSongImage() {
  const ctx = useContext(SongImageContext);
  if (!ctx) throw new Error("useSongImage must be used within SongImageProvider");
  return ctx;
}
