import { MusicNoteIcon } from "@phosphor-icons/react";
import { Modal } from "../components/Modal";
import { Button } from "../components/Button";
import { fileNameFromPath } from "../lib/fileNameFromPath";

const INFO_DIALOG_WIDTH = 520;
const NONE_TEXT = "None";
const NEVER_TEXT = "Never";

interface FolderInfoDialogProps {
  songId: string;
  name: string;
  midiPath: string | null;
  thumbnail: string | null;
  saveCount: number;
  lastUsed: string | null;
  onClose: () => void;
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="folder-info__row">
      <span className="folder-info__label">{label}</span>
      <span className="folder-info__value">{value}</span>
    </div>
  );
}

export function FolderInfoDialog({ songId, name, midiPath, thumbnail, saveCount, lastUsed, onClose }: FolderInfoDialogProps) {
  return (
    <Modal
      title="Folder info"
      onClose={onClose}
      hideClose
      width={INFO_DIALOG_WIDTH}
      height="auto"
      footer={<Button onClick={onClose}>Close</Button>}
    >
      <div className="folder-info">
        <div className="folder-info__image">
          {thumbnail ? (
            <img src={thumbnail} alt="" />
          ) : (
            <span className="folder-info__placeholder">
              <MusicNoteIcon weight="fill" />
            </span>
          )}
        </div>
        <div className="folder-info__rows">
          <Row label="Name" value={name} />
          <Row label="MIDI file" value={midiPath ? fileNameFromPath(midiPath) : NONE_TEXT} />
          <Row label="MIDI location" value={midiPath ?? NONE_TEXT} />
          <Row label="Saves" value={`${saveCount} ${saveCount === 1 ? "save" : "saves"}`} />
          <Row label="Last used" value={lastUsed ?? NEVER_TEXT} />
          <Row label="Folder ID" value={songId} />
        </div>
      </div>
    </Modal>
  );
}
