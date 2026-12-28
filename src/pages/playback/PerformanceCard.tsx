import { Card } from "../../components/Card";
import { ArrowCounterClockwiseIcon } from "@phosphor-icons/react";
import { ToggleSwitch } from "../../components/ToggleSwitch";
import { PEDAL_MAPPING, type PlaybackConfig } from "./types";
import { Button } from "../../components/Button";
import { NumberInput, Select } from "../../components/Field";
import { Label } from "../../components/Label";
import { InfoTip } from "../../components/InfoTip";

const PEDAL_STYLE_NOTE = "PedalAI or Adaptive is recommended, or pick None or no pedal event generation";

const PEDAL_LABELS = Object.keys(PEDAL_MAPPING);
const PEDAL_MAPPING_INV: Record<string, string> = Object.fromEntries(
  Object.entries(PEDAL_MAPPING).map(([label, value]) => [value, label]),
);

interface PerformanceCardProps {
  config: PlaybackConfig;
  onChange: (patch: Partial<PlaybackConfig>) => void;
  onReset: () => void;
  /** Whether the loaded file has its own pedal; null while nothing is loaded. */
  fileHasPedal: boolean | null;
}

export function PerformanceCard({ config, onChange, onReset, fileHasPedal }: PerformanceCardProps) {
  return (
    <Card
      title="PERFORMANCE"
      titleButtons={
        <Button variant="icon" subtle danger onClick={onReset} title="Reset">
          <ArrowCounterClockwiseIcon weight="fill" />
        </Button>
      }
      className="performance-card"
    >
      <div className="control-row">
        <div className="control-row__label">
          <Label>Pedal Style</Label>
          <InfoTip text={PEDAL_STYLE_NOTE} />
        </div>
        <Select
          value={PEDAL_MAPPING_INV[config.pedal_style] ?? "PedalAI"}
          onChange={(e) => onChange({ pedal_style: PEDAL_MAPPING[e.target.value] })}
        >
          {PEDAL_LABELS.map((l) => (
            <option key={l} value={l}>
              {l}
            </option>
          ))}
        </Select>
      </div>
      <div className="control-row">
        <ToggleSwitch
          checked={config.pedal_before_humanize}
          onChange={(v) => onChange({ pedal_before_humanize: v })}
          label="Generate Pedal Events Before Humanizing"
        />
      </div>

      <div className="control-row">
        <div className="control-row__label">
          <Label>Transpose</Label>
        </div>
        <NumberInput
          min={-24}
          max={24}
          value={config.transpose}
          onChange={(e) => onChange({ transpose: Number(e.target.value) })}
        />
        <span className="control-row__suffix">st</span>
      </div>

      <div className="control-row">
        <ToggleSwitch
          checked={config.use_midi_pedal}
          onChange={(v) => onChange({ use_midi_pedal: v })}
          label="Use the pedal from the MIDI file"
        />
        <InfoTip text="Plays the sustain pedal written in the .mid file instead of Pedal Style. Files without one still use Pedal Style." />
      </div>
      {fileHasPedal === false && config.use_midi_pedal && (
        <p className="performance-card__hint">This file has no pedal, so Pedal Style is used.</p>
      )}

      <div className="control-row">
        <ToggleSwitch
          checked={config.hands_from_tracks}
          onChange={(v) => onChange({ hands_from_tracks: v })}
          label="Use hands from the MIDI tracks"
        />
        <InfoTip text="Higher tracks are the right hand, lower tracks the left (MuseScore writes one track per staff). Files with a single track, or with this off, are split at middle C." />
      </div>
    </Card>
  );
}
