import { Checkbox, Select } from "./Field";
import type { HandRole, PartRows, PartRowState, TrackRow } from "../lib/partSelection";

interface PartsListProps {
  tracks: TrackRow[];
  rows: PartRows;
  onChange: (index: number, patch: Partial<PartRowState>) => void;
}

export const PART_COLUMN_LABEL = "Part";
export const HAND_COLUMN_LABEL = "Hand assignment";

export function PartsListHeader() {
  return (
    <div className="parts-list__header">
      <span>{PART_COLUMN_LABEL}</span>
      <span>{HAND_COLUMN_LABEL}</span>
    </div>
  );
}

export function PartsList({ tracks, rows, onChange }: PartsListProps) {
  return (
    <ul className="parts-list">
      {tracks.map((t) => (
        <li key={t.index} className="parts-list__row">
          <label className="parts-list__main">
            <Checkbox
              checked={rows[t.index].included}
              aria-label={`Play ${t.name}`}
              onChange={(e) => onChange(t.index, { included: e.target.checked })}
            />
            <span className="parts-list__text">
              <span className="parts-list__name">{t.name}</span>
              <span className="parts-list__meta">
                {t.instrument} · {t.noteCount} notes
              </span>
            </span>
          </label>
          <Select
            aria-label={`Hand for ${t.name}`}
            value={rows[t.index].role}
            onChange={(e) => onChange(t.index, { role: e.target.value as HandRole })}
          >
            <option>Auto-Detect</option>
            <option>Left Hand</option>
            <option>Right Hand</option>
          </Select>
        </li>
      ))}
    </ul>
  );
}
