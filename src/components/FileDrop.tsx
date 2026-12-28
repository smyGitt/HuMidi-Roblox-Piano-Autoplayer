import { useEffect, useRef, useState } from "react";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { dropOnPage } from "../lib/dropTarget";
import { isTauri } from "../lib/tauri";
import { useLog } from "../state/LogContext";
import { usePlaybackEngine } from "../state/PlaybackEngineContext";
import { usePlaylist } from "../state/PlaylistContext";

const isMidi = (path: string) => /\.midi?$/i.test(path);

/** Loads .mid files dropped on the window, the same way the open button does. */
export function FileDrop() {
  const { appendLog } = useLog();
  const engine = usePlaybackEngine();
  const playlist = usePlaylist();
  const [hovering, setHovering] = useState(false);

  // The listener is added once, so it reads the current functions from here.
  const onDropRef = useRef((_paths: string[]) => {});
  onDropRef.current = (paths) => {
    const files = paths.filter(isMidi);
    if (files.length === 0) appendLog("Only .mid and .midi files can be dropped here");
    else if (dropOnPage(files)) return;
    else if (files.length === 1) void engine.loadFile(files[0], files[0].split(/[\\/]/).pop() ?? files[0]);
    else playlist.queueFiles(files);
  };

  useEffect(() => {
    if (!isTauri()) return;
    const unlisten = getCurrentWebview().onDragDropEvent(({ payload }) => {
      if (payload.type === "enter") setHovering(payload.paths.some(isMidi));
      else if (payload.type === "leave") setHovering(false);
      else if (payload.type === "drop") {
        setHovering(false);
        onDropRef.current(payload.paths);
      }
    });
    return () => void unlisten.then((stop) => stop());
  }, []);

  return hovering ? <div className="file-drop">Drop MIDI files to load</div> : null;
}
