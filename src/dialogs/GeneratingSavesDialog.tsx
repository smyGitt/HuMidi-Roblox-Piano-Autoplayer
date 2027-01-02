import { Modal } from "../components/Modal";
import { Button } from "../components/Button";
import { Label } from "../components/Label";

const GENERATING_DIALOG_WIDTH = 420;

interface GeneratingSavesDialogProps {
  progress: string;
  onCancel: () => void;
}

export function GeneratingSavesDialog({ progress, onCancel }: GeneratingSavesDialogProps) {
  return (
    <Modal
      title="Generating saves"
      onClose={onCancel}
      hideClose
      width={GENERATING_DIALOG_WIDTH}
      footer={<Button onClick={onCancel}>Cancel</Button>}
    >
      <Label>{progress}</Label>
    </Modal>
  );
}
