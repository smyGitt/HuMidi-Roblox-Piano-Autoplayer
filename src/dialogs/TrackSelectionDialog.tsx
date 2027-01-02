import { useState } from "react";
import { Modal } from "../components/Modal";
import { Button } from "../components/Button";
import { PartsTable } from "../components/PartsTable";
import {
  initialPartRows,
  patchPartRow,
  selectionFromRows,
  type HandRole,
  type TrackRow,
} from "../lib/partSelection";

export type { HandRole, TrackRow };

interface TrackSelectionDialogProps {
  tracks: TrackRow[];
  onCancel: () => void;
  onConfirm: (selection: { index: number; role: HandRole }[]) => void;
}

export function TrackSelectionDialog({ tracks, onCancel, onConfirm }: TrackSelectionDialogProps) {
  const [rows, setRows] = useState(() => initialPartRows(tracks));

  return (
    <Modal
      title="PARTS"
      onClose={onCancel}
      width="fit-content"
      height="auto"
      footer={
        <>
          <Button onClick={onCancel}>
            Cancel
          </Button>
          <Button variant="accent" onClick={() => onConfirm(selectionFromRows(tracks, rows))}>
            OK
          </Button>
        </>
      }
    >
      <PartsTable tracks={tracks} rows={rows} onChange={(index, patch) => setRows((r) => patchPartRow(r, index, patch))} />
    </Modal>
  );
}
