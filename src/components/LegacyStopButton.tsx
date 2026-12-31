import { StopIcon } from "@phosphor-icons/react";
import { Button } from "./Button";

/**
 * LEGACY, NOT USED: the transport bar's Stop button, kept for reference.
 *
 * It was removed from the UI (expanded bar and mini window) at Kevin's request, because Pause plus
 * "To start" covers it. Nothing renders or wires this component. The engine side is still live:
 * `engine.stop()` (used when loading files, saves and sheets, recompiling and clearing the song),
 * the `stop_playback` command and `PlaybackCommand::Stop`.
 *
 * It sat after the Play/Pause button in the controls row:
 * `<LegacyStopButton onStop={() => void engine.stop()} disabled={status === "unloaded"} />`
 */
export function LegacyStopButton({ onStop, disabled }: { onStop: () => void; disabled?: boolean }) {
  return (
    <Button variant="icon" subtle glow size="lg" onClick={onStop} disabled={disabled} title="Stop">
      <StopIcon weight="fill" />
    </Button>
  );
}
