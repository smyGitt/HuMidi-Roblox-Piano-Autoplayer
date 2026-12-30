import { usePlaybackConfig } from "../../state/PlaybackConfigContext";

/** Says where a change made on this page is going. */
export function SongSettingsNote() {
  const { hasSongSettings } = usePlaybackConfig();
  if (!hasSongSettings) return null;
  return <p className="song-settings__note">This song has its own settings. Changes here are saved to it only.</p>;
}
