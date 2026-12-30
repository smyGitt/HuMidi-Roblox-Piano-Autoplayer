import { useState } from "react";
import { SlidersHorizontalIcon } from "@phosphor-icons/react";
import { Button } from "./Button";
import { SongSettingsDialog } from "../dialogs/SongSettingsDialog";
import { usePlaybackConfig } from "../state/PlaybackConfigContext";

/** Opens a file's own settings; coloured when it has some. */
export function SongSettingsButton({ path }: { path: string }) {
  const { songSettings } = usePlaybackConfig();
  const [open, setOpen] = useState(false);
  const custom = songSettings[path] !== undefined;
  return (
    <>
      <Button
        variant="icon"
        subtle
        size="sm"
        className={custom ? "song-settings__button--custom" : undefined}
        disabled={!path}
        aria-label="Song settings"
        title={custom ? "Song settings (custom)" : "Song settings"}
        onClick={() => setOpen(true)}
      >
        <SlidersHorizontalIcon weight="fill" />
      </Button>
      {open && <SongSettingsDialog path={path} onClose={() => setOpen(false)} />}
    </>
  );
}
