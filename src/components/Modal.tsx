import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { XIcon } from "@phosphor-icons/react";
import { Button } from "./Button";
import { isUiLocked, onUiLocked } from "../lib/interactionLock";

interface ModalProps {
  title: string;
  onClose: () => void;
  hideClose?: boolean;
  footer?: ReactNode;
  width?: number | string;
  height?: number | "auto";
  children: ReactNode;
}

export function Modal({ title, onClose, hideClose, footer, width = 600, height = 400, children }: ModalProps) {
  // While a song plays the app is locked, so a modal closes when the lock turns on and cannot stay open (or open) during it.
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    if (isUiLocked()) onCloseRef.current();
    return onUiLocked(() => onCloseRef.current());
  }, []);

  // Drawn on document.body, outside every card, so no ancestor's stacking context can put the top bar or the
  // sidebar above it and the backdrop dims the whole window.
  return createPortal(
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal"
        style={{ width, height }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal__title-row">
          <span className="modal__title">{title}</span>
          {!hideClose && (
            <Button variant="icon" subtle className="modal__close" aria-label="Close" title="Close" onClick={onClose}>
              <XIcon weight="bold" />
            </Button>
          )}
        </div>
        <div className="modal__body">{children}</div>
        {footer && <div className="modal__footer">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}
