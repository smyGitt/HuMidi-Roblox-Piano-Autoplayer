import { Button } from "../../components/Button";
import { Label } from "../../components/Label";
import type { SavedSong } from "./SavedSongsPanel";

interface SaveRowProps {
  save: SavedSong;
  expanded: boolean;
  onToggle: () => void;
  onLoad: (filepath: string) => void;
  onLoadAndEdit: (filepath: string) => void;
  onRename: (filepath: string, newName: string) => void;
  onDelete: (filepath: string) => void;
}

export function SaveRow({ save, expanded, onToggle, onLoad, onLoadAndEdit, onRename, onDelete }: SaveRowProps) {
  function rename() {
    const next = window.prompt("New name", save.saveName)?.trim();
    if (next && next !== save.saveName) onRename(save.filepath, next);
  }

  function remove() {
    if (window.confirm(`Delete "${save.saveName}"? This cannot be undone.`)) onDelete(save.filepath);
  }

  return (
    <div role="row" className="save-card save-row" aria-expanded={expanded}>
      <div className="save-row__head" onClick={onToggle}>
        <span role="cell" className="save-card__name">
          <Label>{save.saveName}</Label>
        </span>
        <span role="cell" className="save-card__time">
          <Label>{save.timeStr}</Label>
        </span>
      </div>
      {expanded && (
        <div className="save-row__actions">
          <Button onClick={rename}>Rename</Button>
          <Button onClick={remove}>Delete</Button>
          <Button onClick={() => onLoadAndEdit(save.filepath)}>Load and Edit</Button>
          <Button variant="accent" onClick={() => onLoad(save.filepath)}>
            Load
          </Button>
        </div>
      )}
    </div>
  );
}
