import { useEffect } from "react";

const TYPING_TARGETS = "input, textarea, select, [contenteditable='true']";
const OPEN_DIALOG = ".modal-overlay";

function targetPage(key: string, page: number, last: number): number | null {
  if (key === "ArrowLeft" || key === "PageUp") return Math.max(0, page - 1);
  if (key === "ArrowRight" || key === "PageDown") return Math.min(last, page + 1);
  if (key === "Home") return 0;
  if (key === "End") return last;
  return null;
}

export function usePageKeys(enabled: boolean, page: number, pageCount: number, onPage: (page: number) => void) {
  useEffect(() => {
    if (!enabled) return;
    function turn(event: KeyboardEvent) {
      if (event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
      if (event.target instanceof Element && event.target.closest(TYPING_TARGETS)) return;
      if (document.querySelector(OPEN_DIALOG)) return;
      const next = targetPage(event.key, page, pageCount - 1);
      if (next === null) return;
      event.preventDefault();
      onPage(next);
    }
    window.addEventListener("keydown", turn);
    return () => window.removeEventListener("keydown", turn);
  }, [enabled, page, pageCount, onPage]);
}
