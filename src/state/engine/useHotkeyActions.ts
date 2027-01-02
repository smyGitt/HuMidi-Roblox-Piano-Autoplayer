import { useRef } from "react";
import { formatTime } from "../../components/TransportBar";
import { isTauri, showOsd, setSpeed as invokeSetSpeed, type HotkeyAction } from "../../lib/tauri";
import type { PlaybackConfig } from "../../pages/playback/types";
import type { PlaybackClock } from "../playbackClock";
import { liveEcho } from "../../lib/liveEcho";

const SEEK_STEP_SECONDS = 5;
const VOLUME_STEP = 10;
const TEMPO_STEP = 5;

interface Deps {
  clock: PlaybackClock;
  config: PlaybackConfig;
  updateConfig: (patch: Partial<PlaybackConfig>) => void;
  appendLog: (message: string) => void;
  hasCompiledNotes: boolean;
  totalDuration: number;
  originalBpm: number;
  seek: (time: number) => Promise<void>;
}

/** What the in-game hotkeys do, apart from the ones the playlist handles. */
export function useHotkeyActions({
  clock,
  config,
  updateConfig,
  appendLog,
  hasCompiledNotes,
  totalDuration,
  originalBpm,
  seek,
}: Deps) {
  const hotkeyActionRef = useRef<(action: HotkeyAction) => void>(() => {});
  // Live tempo in percent of what the song was compiled at. Not saved.
  const speedRef = useRef(100);
  const applySpeed = (percent: number) => {
    speedRef.current = percent;
    clock.setRate(percent / 100);
    if (isTauri()) void invokeSetSpeed(percent / 100);
  };
  // Hotkeys are pressed while the game has focus, so the feedback goes to the desktop.
  const notify = (icon: string, text: string) => {
    void showOsd(icon, text).catch((err) => appendLog(`Error: ${String(err)}`));
  };
  hotkeyActionRef.current = (action) => {
    // Handled by the playlist.
    if (action === "prev_song" || action === "next_song") return;
    if (action === "live_echo") {
      liveEcho.set(!liveEcho.get());
      notify("dialog-information", `Live delay for typing ${liveEcho.get() ? "on" : "off"}`);
      return;
    }
    if (action === "rewind" || action === "skip") {
      if (!hasCompiledNotes) return;
      const step = action === "rewind" ? -SEEK_STEP_SECONDS : SEEK_STEP_SECONDS;
      const from = clock.time();
      const to = Math.min(Math.max(from + step, 0), totalDuration);
      void seek(to);
      const moved = Math.round(Math.abs(to - from));
      notify(
        step < 0 ? "media-seek-backward" : "media-seek-forward",
        `${step < 0 ? "-" : "+"}${moved}s  ·  ${formatTime(to)} / ${formatTime(totalDuration)}`,
      );
      return;
    }
    if (action === "tempo_down" || action === "tempo_up") {
      const change = action === "tempo_down" ? -TEMPO_STEP : TEMPO_STEP;
      const speed = Math.min(Math.max(speedRef.current + change, 50), 200);
      applySpeed(speed);
      const bpm = Math.round((originalBpm * config.tempo * speed) / 10_000);
      const text = bpm > 0 ? `Tempo ${speed}%  ·  ${bpm} BPM` : `Tempo ${speed}%`;
      appendLog(text);
      notify(change < 0 ? "media-seek-backward" : "media-seek-forward", text);
      return;
    }
    if (!config.midi_connect && !config.velocity_keys) {
      notify("dialog-information", "Velocity is off: enable MIDI Connect Output");
      return;
    }
    const step = action === "velocity_down" ? -VOLUME_STEP : VOLUME_STEP;
    const volume = Math.min(Math.max(config.velocity_scale + step, 10), 150);
    updateConfig({ velocity_scale: volume });
    appendLog(`Velocity volume ${volume}%`);
    const cap = config.velocity_max < 127 ? `  ·  max ${config.velocity_max}` : "";
    notify(step < 0 ? "audio-volume-low" : "audio-volume-high", `Velocity ${volume}%${cap}`);
  };

  return { hotkeyActionRef, speedRef };
}
