import { Checkbox, Select } from "./Field";
import type { HandRole, PartRows, PartRowState, TrackRow } from "../lib/partSelection";

interface PartsTableProps {
  tracks: TrackRow[];
  rows: PartRows;
  onChange: (index: number, patch: Partial<PartRowState>) => void;
}

export function PartsTable({ tracks, rows, onChange }: PartsTableProps) {
  return (
    <div className="track-selection__wrap">
      <table className="track-selection__table">
        <thead>
          <tr>
            <th>Play</th>
            <th>Part Name</th>
            <th>Instrument</th>
            <th>Notes</th>
            <th>Hand Assignment</th>
          </tr>
        </thead>
        <tbody>
          {tracks.map((t) => (
            <tr key={t.index}>
              <td>
                <Checkbox
                  checked={rows[t.index].included}
                  onChange={(e) => onChange(t.index, { included: e.target.checked })}
                />
              </td>
              <td className="track-selection__name">{t.name}</td>
              <td>{t.instrument}</td>
              <td>{t.noteCount}</td>
              <td>
                <Select
                  value={rows[t.index].role}
                  onChange={(e) => onChange(t.index, { role: e.target.value as HandRole })}
                >
                  <option>Auto-Detect</option>
                  <option>Left Hand</option>
                  <option>Right Hand</option>
                </Select>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
