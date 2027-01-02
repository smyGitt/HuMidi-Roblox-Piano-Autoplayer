import { useEffect, useMemo } from "react";
import { isTauri, type BackendNote } from "../../lib/tauri";
import { activePitchesAt, buildNoteTimeline, pedalActiveAt } from "../../lib/noteTimeline";
import type { PlaybackClock } from "../playbackClock";
import type { LiveKeys } from "../liveKeys";

/** Outside the desktop app no backend reports pressed keys, so they are simulated. */
export function usePreviewKeys(
  clock: PlaybackClock,
  liveKeys: LiveKeys,
  running: boolean,
  playedNotes: BackendNote[],
  pedalIntervals: [number, number][],
) {
  const previewTimeline = useMemo(() => buildNoteTimeline(playedNotes), [playedNotes]);

  useEffect(() => {
    if (isTauri()) return;
    if (!running) {
      liveKeys.clear();
      return;
    }
    const simulateKeys = () => {
      const time = clock.time();
      liveKeys.setPitches(activePitchesAt(previewTimeline, time));
      liveKeys.setPedal(pedalActiveAt(pedalIntervals, time));
    };
    simulateKeys();
    return clock.subscribe(simulateKeys);
  }, [clock, liveKeys, running, previewTimeline, pedalIntervals]);
}
