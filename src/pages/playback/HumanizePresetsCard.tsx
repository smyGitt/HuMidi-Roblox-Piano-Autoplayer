import { Button } from "../../components/Button";
import { Card } from "../../components/Card";
import { HUMANIZE_PRESETS, matchesPreset } from "./humanizePresets";
import type { PlaybackConfig } from "./types";

interface HumanizePresetsCardProps {
  config: PlaybackConfig;
  onChange: (patch: Partial<PlaybackConfig>) => void;
}

export function HumanizePresetsCard({ config, onChange }: HumanizePresetsCardProps) {
  return (
    <Card title="PRESETS">
      <div className="control-row">
        {Object.entries(HUMANIZE_PRESETS).map(([name, preset]) => {
          const active = matchesPreset(config, preset);
          return (
            <Button key={name} variant={active ? "accent" : "default"} aria-pressed={active} onClick={() => onChange(preset)}>
              {name}
            </Button>
          );
        })}
      </div>
    </Card>
  );
}
