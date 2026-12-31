import { useEffect } from "react";
import { closeTopDrawer, type DrawerStack } from "./drawerStack";

const DIALOG_SELECTOR = ".modal-overlay";

export function useDrawerEscape(
  stack: DrawerStack,
  setStack: (update: (stack: DrawerStack) => DrawerStack) => void,
  cancelFlow?: (() => void) | null,
) {
  const anyOpen = stack.length > 0;
  useEffect(() => {
    if (!anyOpen) return;
    function onKey(e: KeyboardEvent) {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      if (document.querySelector(DIALOG_SELECTOR)) return;
      if (cancelFlow) cancelFlow();
      else setStack(closeTopDrawer);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [anyOpen, setStack, cancelFlow]);
}
