import { PlusIcon, TrashIcon } from "@phosphor-icons/react";
import { Button } from "../../components/Button";
import { Card } from "../../components/Card";
import { CUSTOM_PRESET, HUMANIZE_PRESETS, type UserPreset } from "./humanizePresets";

interface HumanizePresetsCardProps {
  active: string;
  userPresets: readonly UserPreset[];
  onSelect: (name: string) => void;
  onCreate: () => void;
  onRemove: (name: string) => void;
}

export function HumanizePresetsCard({ active, userPresets, onSelect, onCreate, onRemove }: HumanizePresetsCardProps) {
  function presetButton(name: string) {
    return (
      <Button active={active === name} aria-pressed={active === name} onClick={() => onSelect(name)}>
        {name}
      </Button>
    );
  }

  return (
    <Card title="PRESETS">
      <div className="preset-row">
        {HUMANIZE_PRESETS.map((name) => (
          <span key={name}>{presetButton(name)}</span>
        ))}
        {userPresets.map((preset) => (
          <span key={preset.name} className="preset-row__own">
            {presetButton(preset.name)}
            <Button
              variant="icon"
              subtle
              danger
              aria-label={`Delete ${preset.name}`}
              title={`Delete ${preset.name}`}
              onClick={() => onRemove(preset.name)}
            >
              <TrashIcon weight="fill" />
            </Button>
          </span>
        ))}
        <Button active={active === CUSTOM_PRESET} aria-pressed={active === CUSTOM_PRESET} disabled={active !== CUSTOM_PRESET}>
          {CUSTOM_PRESET}
        </Button>
        <Button variant="icon" subtle aria-label="New preset" title="New preset" onClick={onCreate}>
          <PlusIcon weight="regular" />
        </Button>
      </div>
    </Card>
  );
}
