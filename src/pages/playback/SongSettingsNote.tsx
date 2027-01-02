import { usePlaybackConfig } from "../../state/PlaybackConfigContext";

/** Warns that the loaded song does not follow everything on this page. */
export function SongSettingsNote() {
  const { hasSongSettings } = usePlaybackConfig();
  if (!hasSongSettings) return null;
  return <p className="song-settings__note">These are the global settings. The loaded song plays with its own, so edit those with its song settings button.</p>;
}
