import { useEffect, useRef, useState, type ReactNode } from "react";
import { CaretLeftIcon } from "@phosphor-icons/react";

export const DRAWER_CLOSE_DELAY_MS = 3000;

/** Keeps `hidden` tucked away until the pointer is over this group, so the song name has the room. */
export function ToolDrawer({ hidden, children }: { hidden: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // DOM listeners, not React's: a dialog opened from here is not "inside" the group.
    const enter = () => {
      clearTimeout(timer);
      setOpen(true);
    };
    const leave = () => {
      clearTimeout(timer);
      timer = setTimeout(() => setOpen(false), DRAWER_CLOSE_DELAY_MS);
    };
    node.addEventListener("pointerenter", enter);
    node.addEventListener("pointerleave", leave);
    return () => {
      clearTimeout(timer);
      node.removeEventListener("pointerenter", enter);
      node.removeEventListener("pointerleave", leave);
    };
  }, []);

  return (
    <div ref={ref} className={`tool-drawer${open ? " tool-drawer--open" : ""}`}>
      <CaretLeftIcon weight="fill" className="tool-drawer__hint" aria-hidden />
      <div className="tool-drawer__hidden">{hidden}</div>
      {children}
    </div>
  );
}
