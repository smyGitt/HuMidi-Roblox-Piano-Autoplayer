import { useSyncExternalStore } from "react";
import { Card } from "../../components/Card";
import { NumberInput, Select } from "../../components/Field";
import { ToggleSwitch } from "../../components/ToggleSwitch";
import { InfoTip } from "../../components/InfoTip";
import { liveEcho } from "../../lib/liveEcho";
import type { PlaybackConfig } from "./types";

/** Gap between repeats, in quarter-note beats. */
const GAPS: [number, string][] = [
  [0.0625, "1/64 note"],
  [0.125, "1/32 note"],
  [0.1875, "Dotted 1/32"],
  [0.25, "1/16 note"],
  [0.375, "Dotted 1/16"],
  [0.5, "1/8 note"],
  [0.75, "Dotted 1/8"],
  [1, "1/4 note (1 beat)"],
  [1.5, "Dotted 1/4"],
  [2, "1/2 note (2 beats)"],
  [3, "3 beats"],
  [4, "Whole note (4 beats)"],
];
const REPEATS = [1, 2, 3, 4];

interface LiveDelayCardProps {
  config: PlaybackConfig;
  onChange: (patch: Partial<PlaybackConfig>) => void;
  /** Leaves out echoing your typing, which belongs to no song. */
  songOnly?: boolean;
  /** Leaves out echoing the song, for playing your own keyboard. */
  playingOnly?: boolean;
}

export function LiveDelayCard({ config, onChange, songOnly = false, playingOnly = false }: LiveDelayCardProps) {
  const typing = useSyncExternalStore(liveEcho.subscribe, liveEcho.get);
  return (
    <Card title="LIVE DELAY">
      {!playingOnly && (
        <div className="control-row">
          <ToggleSwitch checked={config.live_delay} onChange={(v) => onChange({ live_delay: v })} label="Echo the song" />
          <InfoTip text="repeats every played note later, with the same keys and velocity, after the humanizer" />
        </div>
      )}
      {!songOnly && (
        <div className="control-row">
          <ToggleSwitch checked={typing} onChange={(v) => liveEcho.set(v)} label="Echo my playing" />
          <InfoTip text="repeats what you play yourself, in any window: computer keys come out as keys, a MIDI keyboard comes out the way it is sent to the game. Turn it off before chatting (hotkey F5 by default). Pressing / pauses it until Enter or Escape" />
        </div>
      )}
      <div className="control-row">
        <span>Delay</span>
        <Select aria-label="Delay" value={config.live_delay_beats} onChange={(e) => onChange({ live_delay_beats: Number(e.target.value) })}>
          {GAPS.map(([beats, name]) => (
            <option key={beats} value={beats}>
              {name}
            </option>
          ))}
        </Select>
      </div>
      <div className="control-row">
        <span>Repeats</span>
        <Select aria-label="Repeats" value={config.live_delay_repeats} onChange={(e) => onChange({ live_delay_repeats: Number(e.target.value) })}>
          {REPEATS.map((n) => (
            <option key={n} value={n}>
              {n}x
            </option>
          ))}
        </Select>
      </div>
      {!songOnly && (
        <div className="control-row">
          <span>BPM for my playing</span>
          <NumberInput
            aria-label="BPM for my playing"
            min={20}
            max={400}
            value={config.live_delay_bpm}
            onChange={(e) => {
              const bpm = Number(e.target.value);
              if (bpm > 0) onChange({ live_delay_bpm: Math.min(bpm, 400) });
            }}
          />
        </div>
      )}
    </Card>
  );
}
