import type { ReactNode } from "react";
import { Button } from "./Button";

interface ModalProps {
  title: string;
  onClose: () => void;
  hideClose?: boolean;
  footer?: ReactNode;
  width?: number;
  height?: number | "auto";
  children: ReactNode;
}

export function Modal({ title, onClose, hideClose, footer, width = 600, height = 400, children }: ModalProps) {
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal"
        style={{ width, height }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal__title-row">
          <span className="modal__title">{title}</span>
          {!hideClose && (
            <Button variant="icon" subtle onClick={onClose}>
              ×
            </Button>
          )}
        </div>
        <div className="modal__body">{children}</div>
        {footer && <div className="modal__footer">{footer}</div>}
      </div>
    </div>
  );
}
