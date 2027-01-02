import { ToggleSwitch } from "../../components/ToggleSwitch";
import { Label } from "../../components/Label";
import type { PlaybackConfig } from "./types";

interface OptionsCardProps {
  config: PlaybackConfig;
  onChange: (patch: Partial<PlaybackConfig>) => void;
}

export function OptionsCard({ config, onChange }: OptionsCardProps) {
  return (
    <section className="pedal-section">
      <Label className="pedal-section__title">OPTIONS</Label>
      <div className="control-row">
        <ToggleSwitch
          checked={config.use_88_key_layout}
          onChange={(v) => onChange({ use_88_key_layout: v })}
          label="88-Key Layout"
        />
      </div>
      <div className="control-row">
        <ToggleSwitch checked={config.countdown} onChange={(v) => onChange({ countdown: v })} label="Countdown" />
      </div>
      <div className="control-row">
        <ToggleSwitch
          checked={config.debug_mode}
          onChange={(v) => onChange({ debug_mode: v })}
          label="Debug Output"
        />
      </div>
    </section>
  );
}
