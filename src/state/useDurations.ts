import { useEffect, useState } from "react";
import { isTauri, midiDurations } from "../lib/tauri";
import { useLog } from "./LogContext";

/** Seconds per file, read as files appear; null when a file could not be read. */
export function useDurations(files: string[]): Record<string, number | null> {
  const { appendLog } = useLog();
  const [durations, setDurations] = useState<Record<string, number | null>>({});
  const key = files.join("\n");
  useEffect(() => {
    if (!isTauri()) return;
    const missing = files.filter((file) => !(file in durations));
    if (missing.length === 0) return;
    midiDurations(missing)
      .then((found) =>
        setDurations((all) => ({ ...all, ...Object.fromEntries(missing.map((file, i) => [file, found?.[i] ?? null])) })),
      )
      .catch((e) => appendLog(String(e)));
  }, [key]);
  return durations;
}
