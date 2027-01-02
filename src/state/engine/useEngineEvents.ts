import { useEffect, type RefObject } from "react";
import { isTauri, onEvent, setSpeed as invokeSetSpeed, type HotkeyAction } from "../../lib/tauri";
import type { PlaybackClock } from "../playbackClock";
import type { LiveKeys } from "../liveKeys";

interface Deps {
  appendLog: (message: string) => void;
  clock: PlaybackClock;
  liveKeys: LiveKeys;
  setIsPlaying: (value: boolean) => void;
  setIsPaused: (value: boolean) => void;
  atEndRef: { current: boolean };
  speedRef: RefObject<number>;
  isPlayingRef: RefObject<boolean>;
  togglePauseRef: RefObject<() => Promise<void>>;
  playRef: RefObject<() => Promise<void>>;
  saveRef: RefObject<() => unknown>;
  hotkeyActionRef: RefObject<(action: HotkeyAction) => void>;
}

/** Subscribes to what the backend reports while a song plays. */
export function useEngineEvents({
  appendLog,
  clock,
  liveKeys,
  setIsPlaying,
  setIsPaused,
  atEndRef,
  speedRef,
  isPlayingRef,
  togglePauseRef,
  playRef,
  saveRef,
  hotkeyActionRef,
}: Deps) {
  useEffect(() => {
    if (!isTauri()) return;
    const unlisten: Promise<() => void>[] = [
      onEvent("status_updated", (msg) => appendLog(msg)),
      onEvent("progress_updated", (t) => clock.report(t)),
      onEvent("playback_finished", () => {
        atEndRef.current = false;
        setIsPlaying(false);
        setIsPaused(false);
        appendLog("Playback finished");
      }),
      onEvent("visualizer_updated", (pitches) => liveKeys.setPitches(pitches)),
      onEvent("pedal_updated", (active) => liveKeys.setPedal(active)),
      onEvent("auto_paused", () => {
        atEndRef.current = true;
        setIsPaused(true);
      }),
      onEvent("error_occurred", (msg) => appendLog(`Error: ${msg}`)),
      onEvent("playback_started", () => {
        // Each playback thread starts at 100%.
        if (speedRef.current !== 100) void invokeSetSpeed(speedRef.current / 100);
        atEndRef.current = false;
        setIsPlaying(true);
      }),
      onEvent("hotkey_toggle_requested", () => {
        void (isPlayingRef.current ? togglePauseRef.current() : playRef.current());
      }),
      onEvent("hotkey_action_requested", (action) => {
        hotkeyActionRef.current(action);
      }),
      onEvent("hotkey_save_requested", () => {
        void saveRef.current();
      }),
    ];
    return () => {
      unlisten.forEach((p) => p.then((fn) => fn()));
    };
  }, [appendLog, clock, liveKeys]);
}
