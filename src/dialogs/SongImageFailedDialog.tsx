import { MessageModal } from "../components/MessageModal";

const DIALOG_WIDTH = 480;
const DIALOG_HEIGHT = 260;

interface SongImageFailedDialogProps {
  message: string;
  onDismiss: () => void;
}

export function SongImageFailedDialog({ message, onDismiss }: SongImageFailedDialogProps) {
  return (
    <MessageModal
      title="Song image"
      width={DIALOG_WIDTH}
      height={DIALOG_HEIGHT}
      body={message}
      buttons={[{ label: "OK", variant: "accent", onClick: onDismiss }]}
      onClose={onDismiss}
    />
  );
}
