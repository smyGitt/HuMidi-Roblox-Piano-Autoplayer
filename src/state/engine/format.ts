import type { TrackPart } from "../../pages/playback/LoadedParts";
import type { PedalAiStats } from "../../pages/playback/PedalAiCard";

export function fileNameFromPath(path: string): string {
  return path.split(/[\\/]/).pop() ?? path;
}

export function toTrackPart(name: string, noteCount: number, role: string): TrackPart {
  const roleLabel = role === "Auto-Detect" ? "Auto" : role === "Left Hand" ? "Left" : "Right";
  return { name, meta: `♩ ${noteCount} · ${roleLabel}` };
}

export function formatSnapshotDuration(totalDur: number): string {
  const minutes = Math.floor(totalDur / 60);
  const seconds = Math.floor(totalDur % 60);
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}


export function statsFromIntervals(intervals: [number, number][], totalDuration: number): PedalAiStats | null {
  if (intervals.length === 0) return null;
  const durations = intervals.map(([s, e]) => e - s);
  const avgDur = durations.reduce((a, b) => a + b, 0) / durations.length;
  return {
    avgDur,
    minDur: Math.min(...durations),
    maxDur: Math.max(...durations),
    pressesPerMin: totalDuration > 0 ? (intervals.length / totalDuration) * 60 : 0,
  };
}
