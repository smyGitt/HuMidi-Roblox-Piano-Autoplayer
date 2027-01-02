import { ACCESSIBILITY_NEEDED, ACCESSIBILITY_REAPPLY_TIP, ACCESSIBILITY_STEPS } from "../lib/accessibilityText";
import { openAccessibilitySettings } from "../lib/tauri";
import { Button } from "./Button";

interface AccessibilityNoticeProps {
  onDismiss: () => void;
}

export function AccessibilityNotice({ onDismiss }: AccessibilityNoticeProps) {
  function openSettings() {
    openAccessibilitySettings().catch(() => {});
  }

  return (
    <div className="accessibility-notice" role="status">
      <p className="accessibility-notice__text">
        {`${ACCESSIBILITY_NEEDED} ${ACCESSIBILITY_STEPS} ${ACCESSIBILITY_REAPPLY_TIP}`}
      </p>
      <div className="accessibility-notice__buttons">
        <Button variant="accent" onClick={openSettings}>
          Open System Settings
        </Button>
        <Button onClick={onDismiss}>Dismiss</Button>
      </div>
    </div>
  );
}
