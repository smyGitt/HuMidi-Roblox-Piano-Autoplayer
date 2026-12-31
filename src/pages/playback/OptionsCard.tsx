import { Card } from "../../components/Card";
import { ArrowCounterClockwiseIcon } from "@phosphor-icons/react";
import { ToggleSwitch } from "../../components/ToggleSwitch";
import type { PlaybackConfig } from "./types";
import { Button } from "../../components/Button";
import { optionsSummary } from "./sectionSummaries";

interface OptionsCardProps {
  config: PlaybackConfig;
  onChange: (patch: Partial<PlaybackConfig>) => void;
  onReset: () => void;
  defaultOpen?: boolean;
}

export function OptionsCard({ config, onChange, onReset, defaultOpen }: OptionsCardProps) {
  return (
    <Card
      title="OPTIONS"
      titleButtons={
        <Button variant="icon" subtle danger onClick={onReset} title="Reset">
          <ArrowCounterClockwiseIcon weight="fill" />
        </Button>
      }
      className="options-card"
      accordion={{ summary: optionsSummary(config), defaultOpen }}
    >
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
          checked={config.release_pedal_on_start}
          onChange={(v) => onChange({ release_pedal_on_start: v })}
          label="Release Spacebar at Start"
        />
      </div>
      <div className="control-row">
        <ToggleSwitch
          checked={config.debug_mode}
          onChange={(v) => onChange({ debug_mode: v })}
          label="Debug Output"
        />
      </div>
    </Card>
  );
}
