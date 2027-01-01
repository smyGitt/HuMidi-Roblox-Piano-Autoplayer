import { CaretLeftIcon, PlusIcon, TrashIcon } from "@phosphor-icons/react";
import { Button } from "../../components/Button";
import type { UserPreset } from "./humanizePresets";

interface HumanizeSavedPresetsProps {
  active: string;
  userPresets: readonly UserPreset[];
  onSelect: (name: string) => void;
  onRemove: (name: string) => void;
  onCreate: () => void;
  onBack: () => void;
}

export function HumanizeSavedPresets({ active, userPresets, onSelect, onRemove, onCreate, onBack }: HumanizeSavedPresetsProps) {
  return (
    <div className="playback-tab__humanize-page humanize-saved">
      <div className="humanize-saved__top">
        <Button className="humanize-back" onClick={onBack}>
          <CaretLeftIcon weight="regular" />
          Back to presets
        </Button>
        <Button className="humanize-back" onClick={onCreate}>
          <PlusIcon weight="regular" />
          Create new preset
        </Button>
      </div>
      {userPresets.length === 0 ? (
        <p className="humanize-saved__empty">No saved presets yet.</p>
      ) : (
        <ul className="humanize-saved__list">
          {userPresets.map((preset) => (
            <li key={preset.name} className="humanize-saved__item">
              <Button
                className="humanize-saved__preset"
                active={active === preset.name}
                aria-pressed={active === preset.name}
                onClick={() => onSelect(preset.name)}
              >
                <span className="saved-preset__name">{preset.name}</span>
              </Button>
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
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
