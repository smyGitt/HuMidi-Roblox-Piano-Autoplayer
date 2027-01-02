import { useState } from "react";
import { HeartIcon, InfoIcon, PushPinIcon } from "@phosphor-icons/react";
import { Button } from "../../components/Button";
import { Label } from "../../components/Label";
import { Checkbox } from "../../components/Field";
import { SaveRowMenu } from "./SaveRowMenu";
import { SaveInfoDialog } from "../../dialogs/SaveInfoDialog";
import type { SavedSong } from "./SavedSongsPanel";

interface SaveTrackRowProps {
  save: SavedSong;
  /** 1-based position in the list, shown in the # column. */
  index: number;
  hearted: boolean;
  pinned: boolean;
  /** Whether the song plays from this save instead of its MIDI. */
  checked: boolean;
  onToggleChecked: () => void;
  onToggleHeart: () => void;
  onTogglePin: () => void;
  onLoad: (filepath: string) => void;
  onLoadAndEdit: (filepath: string) => void;
  onRename: (filepath: string, newName: string) => void;
  onDelete: (filepath: string) => void;
}

/** One save as a track-list row: name and date, then the info, heart and pin buttons. The vertical-dots button at the end opens the save's actions. */
export function SaveTrackRow({
  save,
  index,
  hearted,
  pinned,
  checked,
  onToggleChecked,
  onToggleHeart,
  onTogglePin,
  onLoad,
  onLoadAndEdit,
  onRename,
  onDelete,
}: SaveTrackRowProps) {
  const [showingInfo, setShowingInfo] = useState(false);

  function rename() {
    const next = window.prompt("New name", save.saveName)?.trim();
    if (next && next !== save.saveName) onRename(save.filepath, next);
  }

  function remove() {
    if (window.confirm(`Delete "${save.saveName}"? This cannot be undone.`)) onDelete(save.filepath);
  }

  const heartLabel = hearted ? "Remove from favourites" : "Add to favourites";
  const pinLabel = pinned ? "Unpin" : "Pin to top";

  return (
    <div role="row" className="save-track">
      <div className="save-track__head">
        <span className="save-track__number">{index}</span>
        <span className="save-track__check">
          <Checkbox
            checked={checked}
            onChange={onToggleChecked}
            aria-label={`Play ${save.saveName} instead`}
            title="Play this instead of the MIDI"
          />
        </span>
        <span role="cell" className="save-track__name">
          <Label>{save.saveName}</Label>
        </span>
        <span role="cell" className="save-track__time">
          <Label>{save.timeStr}</Label>
        </span>
        <span className="save-track__buttons">
          <Button variant="icon" subtle size="md" aria-label="Save details" title="Save details" onClick={() => setShowingInfo(true)}>
            <InfoIcon />
          </Button>
          <Button variant="icon" subtle size="md" aria-label={heartLabel} title={heartLabel} aria-pressed={hearted} onClick={onToggleHeart}>
            {hearted ? <HeartIcon weight="fill" /> : <HeartIcon />}
          </Button>
          <Button variant="icon" subtle size="md" aria-label={pinLabel} title={pinLabel} aria-pressed={pinned} onClick={onTogglePin}>
            {pinned ? <PushPinIcon weight="fill" /> : <PushPinIcon />}
          </Button>
          <SaveRowMenu
            onLoad={() => onLoad(save.filepath)}
            onLoadAndEdit={() => onLoadAndEdit(save.filepath)}
            onRename={rename}
            onDelete={remove}
          />
        </span>
      </div>
      {showingInfo && (
        <SaveInfoDialog
          filepath={save.filepath}
          saveName={save.saveName}
          hearted={hearted}
          pinned={pinned}
          onClose={() => setShowingInfo(false)}
        />
      )}
    </div>
  );
}
