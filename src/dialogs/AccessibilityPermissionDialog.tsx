import { MessageModal } from "../components/MessageModal";
import { ACCESSIBILITY_NEEDED, ACCESSIBILITY_REAPPLY_TIP, ACCESSIBILITY_STEPS } from "../lib/accessibilityText";
import { openAccessibilitySettings, requestAccessibilityPermission } from "../lib/tauri";

const DIALOG_WIDTH = 520;
const DIALOG_HEIGHT = 380;

const BODY = `${ACCESSIBILITY_NEEDED} macOS has not granted it yet. ${ACCESSIBILITY_STEPS} ${ACCESSIBILITY_REAPPLY_TIP}`;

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
