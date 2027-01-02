import { useState } from "react";
import { Modal } from "../components/Modal";
import { Button } from "../components/Button";
import { Label } from "../components/Label";
import { TextInput } from "../components/Field";

const RENAME_DIALOG_WIDTH = 420;

interface RenameSongDialogProps {
  name: string;
  /** Saves the new name; resolves to a problem message to show, or null when it worked. */
  onRename: (name: string) => Promise<string | null>;
  onClose: () => void;
}

/** Edits only the song's title (the title part of the old combined edit dialog). */
export function RenameSongDialog({ name, onRename, onClose }: RenameSongDialogProps) {
  const [draft, setDraft] = useState(name);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    if (draft === name) {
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
      title="Edit title"
      onClose={onClose}
      hideClose
      width={RENAME_DIALOG_WIDTH}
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
      <div className="edit-folder__field">
        <Label>Title</Label>
        <TextInput
          autoFocus
          aria-label="Title"
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value);
            setError(null);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") void save();
          }}
        />
        {error && <span className="save-dialog__error">{error}</span>}
      </div>
    </Modal>
  );
}
