import { useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "../components/Button";
import { Modal } from "../components/Modal";
import { songName } from "../lib/playlist";
import { LiveDelayCard } from "../pages/playback/LiveDelayCard";
import { HumanizeControls } from "../pages/playback/HumanizeControls";
import { PerformanceCard } from "../pages/playback/PerformanceCard";
import { TempoCard } from "../pages/playback/TempoCard";
import { VelocityCard } from "../pages/playback/VelocityCard";
import type { PlaybackConfig } from "../pages/playback/types";
import { usePlaybackConfig } from "../state/PlaybackConfigContext";
import { usePlaybackEngine } from "../state/PlaybackEngineContext";

const PAGES = ["Playback", "Humanize"] as const;

interface SongSettingsDialogProps {
  path: string;
  onClose: () => void;
}

/** Edits one file's settings as a draft; nothing changes until Save. */
export function SongSettingsDialog({ path, onClose }: SongSettingsDialogProps) {
  const { configFor, saveSongSettings, songSettings } = usePlaybackConfig();
  const engine = usePlaybackEngine();
  const [draft, setDraft] = useState<PlaybackConfig>(() => configFor(path));
  const [page, setPage] = useState<(typeof PAGES)[number]>("Playback");
  const change = (patch: Partial<PlaybackConfig>) => setDraft((c) => ({ ...c, ...patch }));
  const loaded = engine.midiFilePath === path;

  function finish(settings: PlaybackConfig | null) {
    saveSongSettings(path, settings);
    onClose();
  }

  // In a portal so the player bar's and the list's styles do not reach inside.
  return createPortal(
    <Modal
      title="Custom setting for this song"
      // A slider drag that ends outside must not throw the draft away.
      onClose={() => {}}
      hideClose
      width={720}
      height={560}
      footer={
        <>
          {songSettings[path] && (
            <Button danger subtle onClick={() => finish(null)}>
              Use default settings
            </Button>
          )}
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="accent" onClick={() => finish(draft)}>
            Save
          </Button>
        </>
      }
    >
      <div className="song-settings">
        <p className="song-settings__name">{songName(path)}</p>
        <div className="song-settings__tabs">
          {PAGES.map((name) => (
            <Button key={name} variant="tab" active={page === name} onClick={() => setPage(name)}>
              {name}
            </Button>
          ))}
        </div>
        {page === "Playback" ? (
          <div className="playback-tab__playback-page">
            <PerformanceCard
              config={draft}
              onChange={change}
              onReset={() => change({ transpose: 0, pedal_style: "ai", pedal_before_humanize: true, hands_from_tracks: true })}
              fileHasPedal={loaded ? engine.midiPedals > 0 : null}
            />
            <TempoCard
              tempo={draft.tempo}
              originalBpm={loaded ? engine.originalBpm : 0}
              onTempoChange={(tempo) => change({ tempo })}
            />
            <VelocityCard config={draft} onChange={change} />
            <LiveDelayCard config={draft} onChange={change} songOnly />
          </div>
        ) : (
          <div className="playback-tab__humanize-page">
            <HumanizeControls config={draft} onChange={change} />
          </div>
        )}
      </div>
    </Modal>,
    document.body,
  );
}
