import { MessageModal } from "../components/MessageModal";
import { openAccessibilitySettings, requestAccessibilityPermission } from "../lib/tauri";

const DIALOG_WIDTH = 520;
const DIALOG_HEIGHT = 340;

const BODY =
  "HuMidi needs Accessibility permission to press keys for you, and macOS has not granted it yet. " +
  "Open System Settings > Privacy & Security > Accessibility, add HuMidi with the + button if it is not listed, " +
  "and turn its switch on. If playback still does not start afterwards, restart HuMidi and press Play again.";

interface AccessibilityPermissionDialogProps {
  onDismiss: () => void;
}

export function AccessibilityPermissionDialog({ onDismiss }: AccessibilityPermissionDialogProps) {
  function openSettings() {
    openAccessibilitySettings().catch(() => {});
  }

  async function showPrompt() {
    try {
      if ((await requestAccessibilityPermission()) === "granted") onDismiss();
    } catch {
      return;
    }
  }

  return (
    <MessageModal
      title="Accessibility permission needed"
      width={DIALOG_WIDTH}
      height={DIALOG_HEIGHT}
      body={BODY}
      buttons={[
        { label: "Open System Settings", variant: "accent", onClick: openSettings },
        { label: "Show macOS prompt", onClick: () => void showPrompt() },
        { label: "Close", onClick: onDismiss },
      ]}
      onClose={onDismiss}
    />
  );
}
