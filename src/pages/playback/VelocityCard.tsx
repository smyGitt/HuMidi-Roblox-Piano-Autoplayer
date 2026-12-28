import { LockSimpleIcon } from "@phosphor-icons/react";
import { Button } from "../../components/Button";
import { Card } from "../../components/Card";
import { SliderSpinbox } from "../../components/SliderSpinbox";
import type { VelocityShape } from "../../lib/velocity";
import type { PlaybackConfig } from "./types";

const PRESETS: Record<string, VelocityShape> = {
  Original: { velocity_curve: 1, velocity_scale: 100, velocity_min: 1, velocity_max: 127 },
  Soft: { velocity_curve: 1, velocity_scale: 75, velocity_min: 1, velocity_max: 90 },
  "Low Volume": { velocity_curve: 1, velocity_scale: 45, velocity_min: 1, velocity_max: 55 },
};

interface VelocityCardProps {
  config: PlaybackConfig;
  onChange: (patch: Partial<PlaybackConfig>) => void;
}

export function VelocityCard({ config, onChange }: VelocityCardProps) {
  const sliders = [
    { key: "velocity_scale", label: "Volume", min: 10, max: 150, step: 1, suffix: "%" },
    { key: "velocity_max", label: "Max Velocity", min: 1, max: 127, step: 1 },
    { key: "velocity_min", label: "Min Velocity", min: 1, max: 127, step: 1 },
    { key: "velocity_curve", label: "Curve", min: 0.5, max: 2, step: 0.05, decimals: 2 },
  ] as const;

  // Only these two outputs send velocity to the game.
  const locked = !config.midi_connect && !config.velocity_keys;

  return (
    <Card title="VELOCITY">
      {locked && (
        <p className="velocity-card__lock">
          <LockSimpleIcon weight="fill" />
          You have to enable MIDI Connect Output (or Velocity Keys) on Options to unlock this setting.
        </p>
      )}
      <fieldset className="velocity-card__controls" disabled={locked}>
      <div className="control-row">
        {Object.entries(PRESETS).map(([name, preset]) => (
          <Button key={name} onClick={() => onChange(preset)}>
            {name}
          </Button>
        ))}
      </div>
      {sliders.map(({ key, label, ...slider }) => (
        <div className="control-row" key={key}>
          <span>{label}</span>
          <SliderSpinbox {...slider} value={config[key]} onChange={(v) => onChange({ [key]: v })} />
        </div>
      ))}
      </fieldset>
    </Card>
  );
}
