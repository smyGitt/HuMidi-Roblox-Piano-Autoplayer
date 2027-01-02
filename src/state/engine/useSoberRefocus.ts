import { useEffect, useRef, type RefObject } from "react";
import { isTauri, refreshSoberFocus as invokeRefreshSoberFocus } from "../../lib/tauri";
import type { PlaybackConfig } from "../../pages/playback/types";

export function useSoberRefocus(
  running: boolean,
  configRef: RefObject<PlaybackConfig>,
  appendLog: (message: string) => void,
) {
  // After a pause, stop or the end of a song, so that Sober accepts text again.
  // The wait lets the last key releases arrive, and skipping to another song
  // starts playing again within it.
  const needsRefocusRef = useRef(false);
  useEffect(() => {
    if (running) {
      needsRefocusRef.current = true;
      return;
    }
    if (!needsRefocusRef.current) return;
    const timer = setTimeout(() => {
      needsRefocusRef.current = false;
      if (!isTauri() || !configRef.current?.auto_focus_sober) return;
      void invokeRefreshSoberFocus().catch((e) => appendLog(`Could not refocus Sober: ${String(e)}`));
    }, 400);
    return () => clearTimeout(timer);
  }, [running]);
}
