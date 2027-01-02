import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";

const MARGIN = 8;
const GAP = 4;

export interface MenuItem {
  label: string;
  icon?: ReactNode;
  disabled?: boolean;
  active?: boolean;
  title?: string;
  onSelect?: () => void;
  href?: string;
  submenu?: MenuItem[];
}

export interface Anchor {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export const pointAnchor = (x: number, y: number): Anchor => ({ left: x, right: x, top: y, bottom: y });

/** Keeps a box of this size on screen: below the anchor, or flipped where that would be cut off. */
export function placeBeside(
  anchor: Anchor,
  size: { width: number; height: number },
  view: { width: number; height: number },
  side = false,
): { left: number; top: number } {
  const clamp = (value: number, length: number, room: number) => Math.max(MARGIN, Math.min(value, room - length - MARGIN));
  if (side) {
    const right = anchor.right + GAP;
    const left = right + size.width > view.width - MARGIN ? anchor.left - size.width - GAP : right;
    return { left: clamp(left, size.width, view.width), top: clamp(anchor.top, size.height, view.height) };
  }
  const left = anchor.left + size.width > view.width - MARGIN ? anchor.right - size.width : anchor.left;
  const below = anchor.bottom + GAP;
  const top = below + size.height > view.height - MARGIN ? anchor.top - size.height - GAP : below;
  return { left: clamp(left, size.width, view.width), top: clamp(top, size.height, view.height) };
}

/** A box floating over the page, placed so it never leaves the window. */
export function Floating({
  anchor,
  side,
  className,
  children,
  role,
}: {
  anchor: Anchor;
  side?: boolean;
  className?: string;
  children: ReactNode;
  role?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [style, setStyle] = useState<CSSProperties>({ visibility: "hidden" });
  useLayoutEffect(() => {
    const element = box.current;
    if (!element) return;
    const size = { width: element.offsetWidth, height: element.offsetHeight };
    setStyle(placeBeside(anchor, size, { width: window.innerWidth, height: window.innerHeight }, side));
  }, [anchor.left, anchor.top, anchor.right, anchor.bottom, side, children]);
  return createPortal(
    <div ref={box} role={role} className={`floating${className ? ` ${className}` : ""}`} style={style} data-floating>
      {children}
    </div>,
    document.body,
  );
}

/** Calls `close` on Escape, a resize, or a press outside every floating box and `owner`. */
export function useDismiss(open: boolean, close: () => void, owner?: () => Element | null) {
  const closeRef = useRef(close);
  closeRef.current = close;
  useEffect(() => {
    if (!open) return;
    const press = (e: PointerEvent) => {
      const target = e.target as Element;
      if (!target.closest?.("[data-floating]") && !owner?.()?.contains(target)) closeRef.current();
    };
    const key = (e: KeyboardEvent) => e.key === "Escape" && closeRef.current();
    const resize = () => closeRef.current();
    window.addEventListener("pointerdown", press);
    window.addEventListener("keydown", key);
    window.addEventListener("resize", resize);
    return () => {
      window.removeEventListener("pointerdown", press);
      window.removeEventListener("keydown", key);
      window.removeEventListener("resize", resize);
    };
  }, [open]);
}

export function Menu({
  anchor,
  items,
  onClose,
  owner,
}: {
  anchor: Anchor;
  items: MenuItem[];
  onClose: () => void;
  /** The button that opened it, so pressing it again is not an outside press. */
  owner?: () => Element | null;
}) {
  const [sub, setSub] = useState<{ index: number; anchor: Anchor } | null>(null);
  useDismiss(true, onClose, owner);

  function entry(item: MenuItem, index: number, nested: boolean) {
    const content = (
      <>
        <span className="menu__icon">{item.icon}</span>
        <span className="menu__label">{item.label}</span>
        {item.submenu && <span className="menu__arrow">›</span>}
      </>
    );
    const className = `menu__item${item.active ? " menu__item--active" : ""}`;
    if (item.href) {
      return (
        <a key={item.label} role="menuitem" className={className} href={item.href} target="_blank" rel="noreferrer" onClick={onClose}>
          {content}
        </a>
      );
    }
    const openSub = (element: Element) => setSub(item.submenu ? { index, anchor: element.getBoundingClientRect() } : null);
    return (
      <button
        key={`${index}-${item.label}`}
        type="button"
        role="menuitem"
        className={className}
        disabled={item.disabled}
        title={item.title}
        aria-haspopup={item.submenu ? "menu" : undefined}
        onPointerEnter={nested ? undefined : (e) => openSub(e.currentTarget)}
        onClick={(e) => {
          if (item.submenu) return openSub(e.currentTarget);
          item.onSelect?.();
          onClose();
        }}
      >
        {content}
      </button>
    );
  }

  return (
    <>
      <Floating anchor={anchor} className="menu" role="menu">
        {items.map((item, i) => entry(item, i, false))}
      </Floating>
      {sub && items[sub.index]?.submenu && (
        <Floating anchor={sub.anchor} side className="menu" role="menu">
          {items[sub.index].submenu!.map((item, i) => entry(item, i, true))}
        </Floating>
      )}
    </>
  );
}
