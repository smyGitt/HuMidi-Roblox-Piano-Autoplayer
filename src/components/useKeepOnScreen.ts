import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { NO_SHIFT, fitInside, type PopupFit, type PopupRect } from "../lib/popupFit";

/** The window, narrowed by every panel around `element` that clips or scrolls. */
function visibleBounds(element: Element): PopupRect {
  const bounds = { left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight };
  for (let node = element.parentElement; node && node !== document.body; node = node.parentElement) {
    const { overflowX, overflowY } = getComputedStyle(node);
    if ([overflowX, overflowY].every((value) => !value || value === "visible")) continue;
    const rect = node.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) continue;
    bounds.left = Math.max(bounds.left, rect.left);
    bounds.top = Math.max(bounds.top, rect.top);
    bounds.right = Math.min(bounds.right, rect.right);
    bounds.bottom = Math.min(bounds.bottom, rect.bottom);
  }
  return bounds;
}

export function useKeepOnScreen<T extends HTMLElement>(open: boolean) {
  const ref = useRef<T>(null);
  const [fit, setFit] = useState<PopupFit>(NO_SHIFT);

  useLayoutEffect(() => {
    if (!open) {
      setFit(NO_SHIFT);
      return;
    }
    const element = ref.current;
    if (!element) return;
    setFit(fitInside(element.getBoundingClientRect(), visibleBounds(element)));
  }, [open]);

  const style: CSSProperties | undefined = fit.dx === 0 ? undefined : { transform: `translateX(${fit.dx}px)` };
  return { ref, style, aboveClass: fit.above ? " info-tip__text--above" : "" };
}
