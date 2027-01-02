import { useState } from "react";
import { Modal } from "../components/Modal";
import { Button } from "../components/Button";
import { TextInput } from "../components/Field";
import { PRESET_NAME_MAX_LENGTH, validatePresetName, type UserPreset } from "../pages/playback/humanizePresets";

const PRESET_DIALOG_WIDTH = 420;
const PRESET_DIALOG_HEIGHT = 220;

interface HumanizePresetDialogProps {
  userPresets: readonly UserPreset[];
  onCancel: () => void;
  onSave: (name: string) => void;
}

export function HumanizePresetDialog({ userPresets, onCancel, onSave }: HumanizePresetDialogProps) {
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);

  function submit() {
    const problem = validatePresetName(name, userPresets);
    if (problem) {
      setError(problem);
      return;
    }
    onSave(name.trim());
  }

  return (
    <Modal
      title="New preset"
      onClose={onCancel}
      hideClose
      width={PRESET_DIALOG_WIDTH}
      height={PRESET_DIALOG_HEIGHT}
      footer={
        <>
          <Button onClick={onCancel}>Cancel</Button>
          <Button variant="accent" onClick={submit}>
            Save
          </Button>
        </>
      }
    >
      <div className="save-dialog">
        <TextInput
          autoFocus
          maxLength={PRESET_NAME_MAX_LENGTH}
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setError(null);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") submit();
          }}
        />
        {error && <span className="save-dialog__error">{error}</span>}
      </div>
    </Modal>
  );
}
