import { HeartIcon } from "@phosphor-icons/react";
import { Button } from "./Button";
import { usePlaybackEngine } from "../state/PlaybackEngineContext";
import { useHeartedSongs } from "../state/useHeartedSongs";

/** The heart in the transport bar: marks the loaded song as a favourite (saved across restarts). */
export function HeartButton() {
  const engine = usePlaybackEngine();
  const { isHearted, toggle } = useHeartedSongs();
  const songKey = engine.sheetSongId ?? (engine.midiFilePath || engine.fileName);
  if (!songKey) return null;
  const hearted = isHearted(songKey);
  const label = hearted ? "Remove from favourites" : "Add to favourites";
  return (
    <span className="song-heart">
      <Button
        variant="icon"
        subtle
        glow
        size="md"
        aria-label={label}
        title={label}
        aria-pressed={hearted}
        onClick={() => toggle(songKey)}
      >
        {hearted ? <HeartIcon weight="fill" /> : <HeartIcon />}
      </Button>
    </span>
  );
}
