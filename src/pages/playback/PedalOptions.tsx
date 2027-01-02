import { Label } from "../../components/Label";
import { ToggleSwitch } from "../../components/ToggleSwitch";
import { type PlaybackConfig } from "./types";

interface PedalOptionsProps {
  config: PlaybackConfig;
  onChange: (patch: Partial<PlaybackConfig>) => void;
  midiPedalAvailable: boolean;
  disabled?: boolean;
}

export function PedalOptions({ config, onChange, midiPedalAvailable, disabled = false }: PedalOptionsProps) {
  return (
    <section className="pedal-section">
      <Label className="pedal-section__title">PEDAL</Label>
      <div className="control-row">
        <ToggleSwitch
          checked={config.pedal_before_humanize}
          disabled={disabled}
          onChange={(v) => onChange({ pedal_before_humanize: v })}
          label="Generate Pedal Events Before Humanizing"
        />
      </div>
      <div className="control-row">
        <ToggleSwitch
          checked={config.release_pedal_on_start}
          disabled={disabled}
          onChange={(v) => onChange({ release_pedal_on_start: v })}
          label="Release Spacebar at Start"
        />
      </div>
      {midiPedalAvailable && (
        <div className="control-row">
          <ToggleSwitch
            checked={config.use_midi_pedal}
          disabled={disabled}
            onChange={(v) => onChange({ use_midi_pedal: v })}
            label="Use MIDI Pedal"
          />
        </div>
      )}
    </section>
  );
}
