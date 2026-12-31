import { useState } from "react";
import { ImageIcon, MusicNoteIcon, TrashIcon } from "@phosphor-icons/react";
import { Modal } from "../components/Modal";
import { Button } from "../components/Button";
import { Label } from "../components/Label";
import { TextInput } from "../components/Field";

const EDIT_DIALOG_WIDTH = 520;

interface EditFolderDialogProps {
  name: string;
  midiPath: string | null;
  showMidi?: boolean;
  thumbnail: string | null;
  onChangeImage: () => void;
  onRemoveImage: () => void;
  onChangeMidi: () => void;
  onRename: (name: string) => Promise<string | null>;
  onClose: () => void;
}

export function EditFolderDialog({
  name,
  midiPath,
  showMidi = true,
  thumbnail,
  onChangeImage,
  onRemoveImage,
  onChangeMidi,
  onRename,
  onClose,
}: EditFolderDialogProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const shownName = draft ?? name;

  function edit(value: string) {
    setDraft(value === name ? null : value);
    setError(null);
  }

  async function save() {
    if (draft === null) {
      onClose();
      return;
    }
    const problem = await onRename(draft);
    if (problem) {
      setError(problem);
      return;
    }
    onClose();
  }

  return (
    <Modal
      title="Edit folder"
      onClose={onClose}
      hideClose
      width={EDIT_DIALOG_WIDTH}
      height="auto"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="accent" onClick={() => void save()}>
            Save
          </Button>
        </>
      }
    >
      <div className="edit-folder">
        <div className="edit-folder__picture">
          <div className="edit-folder__image">
            {thumbnail ? (
              <img src={thumbnail} alt="" />
            ) : (
              <span className="edit-folder__placeholder">
                <MusicNoteIcon weight="fill" />
              </span>
            )}
            <Button
              variant="bare"
              className="edit-folder__change"
              aria-label="Change picture"
              title="Change picture"
              onClick={onChangeImage}
            >
              <ImageIcon weight="fill" />
            </Button>
          </div>
          {thumbnail && (
            <Button aria-label="Remove picture" title="Remove picture" onClick={onRemoveImage}>
              <TrashIcon weight="fill" />
              Remove
            </Button>
          )}
        </div>
        <div className="edit-folder__field">
          <Label>Name</Label>
          <TextInput
            autoFocus
            aria-label="Name"
            value={shownName}
            onChange={(e) => edit(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") void save();
            }}
          />
          {error && <span className="save-dialog__error">{error}</span>}
        </div>
        {showMidi && (
          <div className="edit-folder__field">
            <Label>MIDI location</Label>
            <div className="edit-folder__location">
              <TextInput aria-label="MIDI location" readOnly value={midiPath ?? ""} placeholder="No MIDI chosen" />
              <Button onClick={onChangeMidi}>Browse</Button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
