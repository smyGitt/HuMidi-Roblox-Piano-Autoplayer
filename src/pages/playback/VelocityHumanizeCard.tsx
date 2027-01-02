import { ArrowCounterClockwiseIcon, LockSimpleIcon } from "@phosphor-icons/react";
import { Button } from "../../components/Button";
import { Card } from "../../components/Card";
import { InfoTip } from "../../components/InfoTip";
import { SliderSpinbox } from "../../components/SliderSpinbox";
import { HumRow } from "./HumRow";
import { VELOCITY_HUMANIZE_DEFAULTS } from "./humanizeDefaults";
import type { PlaybackConfig } from "./types";

interface VelocityHumanizeCardProps {
  config: PlaybackConfig;
  onChange: (patch: Partial<PlaybackConfig>) => void;
}

const EXTRAS = [
  { key: "velocity_smoothness", label: "Consistency", max: 95, suffix: "%", tip: "higher changes loudness gradually, lower jumps from note to note" },
  { key: "melody_accent", label: "Melody Accent", max: 20, suffix: "", tip: "plays the top note of the right hand louder" },
  { key: "left_hand_softness", label: "Softer Left Hand", max: 20, suffix: "", tip: "plays the left hand quieter than the right" },
  { key: "rush_accent", label: "Fast Run Accent", max: 20, suffix: "", tip: "fast runs of neighbouring notes come out louder and less even" },
] as const;

export function VelocityHumanizeCard({ config, onChange }: VelocityHumanizeCardProps) {
  // Only these two outputs send velocity to the game.
  const locked = !config.midi_connect && !config.velocity_keys;

  return (
    <Card
      title="VELOCITY FEEL"
      titleButtons={
        <Button
          variant="icon"
          subtle
          danger
          disabled={locked}
          onClick={() => onChange(VELOCITY_HUMANIZE_DEFAULTS)}
          title="Reset"
        >
          <ArrowCounterClockwiseIcon weight="fill" />
        </Button>
      }
    >
      {locked && (
        <p className="velocity-card__lock">
          <LockSimpleIcon weight="fill" />
          You have to enable MIDI Connect Output (or Velocity Keys) on Options to unlock this setting.
        </p>
      )}
      <fieldset className="velocity-card__controls" disabled={locked}>
        <HumRow
          name="Vary Velocity"
          desc="some notes are a bit louder or softer, like a real player"
          checked={config.vary_velocity}
          onCheckedChange={(v) => onChange({ vary_velocity: v })}
          min={0}
          max={20}
          value={config.velocity_variance}
          suffix=""
          decimals={0}
          onValueChange={(v) => onChange({ velocity_variance: v })}
          range={
            config.random_accuracy
              ? {
                  low: config.velocity_variance_min,
                  onChange: (low, high) => onChange({ velocity_variance_min: low, velocity_variance: high }),
                }
              : undefined
          }
        />
        {EXTRAS.map(({ key, label, max, suffix, tip }) => (
          <div className="control-row hum-row__indent" key={key}>
            <span>{label}</span>
            <InfoTip text={tip} />
            <SliderSpinbox
              min={0}
              max={max}
              value={config[key]}
              suffix={suffix}
              decimals={0}
              disabled={!config.vary_velocity}
              onChange={(v) => onChange({ [key]: v })}
            />
          </div>
        ))}
      </fieldset>
    </Card>
  );
}
