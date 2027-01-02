import {
  isTauri,
  startPlayback as invokeStartPlayback,
  togglePause as invokeTogglePause,
  focusSober as invokeFocusSober,
  stopPlayback as invokeStopPlayback,
  seekPlayback as invokeSeekPlayback,
  blockedInputMessage,
} from "../../lib/tauri";
import type { PlaybackConfig } from "../../pages/playback/types";
import type { PlaybackClock } from "../playbackClock";
import type { SongState } from "./useSongState";

interface Deps {
  song: SongState;
  configRef: { current: PlaybackConfig };
  clock: PlaybackClock;
  atEndRef: { current: boolean };
  isGeneratingPedalRef: { current: boolean };
  isPaused: boolean;
  setIsPlaying: (value: boolean | ((previous: boolean) => boolean)) => void;
  setIsPaused: (value: boolean | ((previous: boolean) => boolean)) => void;
  appendLog: (message: string) => void;
  generatePedal: () => Promise<void>;
}

/** Play, pause, stop and seek. */
export function usePlaybackControls({
  song,
  configRef,
  clock,
  atEndRef,
  isGeneratingPedalRef,
  isPaused,
  setIsPlaying,
  setIsPaused,
  appendLog,
  generatePedal,
}: Deps) {
  const {
    midiFilePath,
    hasCompiledPedal,
    setBlockedInput,
    setPlaybackError,
  } = song;

  function reportPlaybackStartFailure(e: unknown) {
    appendLog(`Failed to start playback: ${String(e)}`);
    const blocked = blockedInputMessage(e);
    if (blocked !== null) setBlockedInput(blocked);
    else setPlaybackError(String(e));
  }

  async function play() {
    if (isGeneratingPedalRef.current) return;
    setIsPaused(false);
    if (!isTauri()) {
      setIsPlaying((p) => !p);
      return;
    }
    setPlaybackError(null);
    try {
      if (!hasCompiledPedal) await generatePedal();
      await invokeStartPlayback(configRef.current, midiFilePath, clock.time());
    } catch (e) {
      reportPlaybackStartFailure(e);
    }
  }

  async function togglePause() {
    if (!isTauri()) {
      setIsPlaying((p) => !p);
      return;
    }
    if (atEndRef.current) {
      atEndRef.current = false;
      clock.jump(0);
      await invokeSeekPlayback(0);
    }
    // Resuming types again, so the game needs the focus back first.
    if (isPaused && configRef.current.auto_focus_sober) {
      await invokeFocusSober().catch((e) => appendLog(`Could not focus Sober: ${String(e)}`));
    }
    setIsPaused((p) => !p);
    await invokeTogglePause();
  }

  async function stop() {
    setIsPaused(false);
    if (!isTauri()) {
      setIsPlaying(false);
      clock.jump(0);
      return;
    }
    atEndRef.current = false;
    await invokeStopPlayback();
    clock.jump(0);
  }

  async function seek(time: number) {
    if (!isTauri()) {
      clock.jump(time);
      return;
    }
    atEndRef.current = false;
    clock.jump(time);
    await invokeSeekPlayback(time);
  }

  return { play, togglePause, stop, seek, reportPlaybackStartFailure };
}
