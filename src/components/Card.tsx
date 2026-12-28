import { useState, type ReactNode } from "react";
import { CaretDownIcon, CaretRightIcon } from "@phosphor-icons/react";
import { Button } from "./Button";
import { Label } from "./Label";

export interface CardAccordion {
  summary: string;
  defaultOpen?: boolean;
}

interface CardProps {
  title: string;
  titleButtons?: ReactNode;
  footer?: ReactNode;
  side?: ReactNode;
  children: ReactNode;
  className?: string;
  accordion?: CardAccordion;
}

export function Card({ title, titleButtons, footer, side, children, className, accordion }: CardProps) {
  const [open, setOpen] = useState(accordion?.defaultOpen ?? true);
  const expanded = !accordion || open;
  const heading = <Label className="card__title">{title}</Label>;
  const shownSide = expanded && side;
  const content = (
    <>
      {title && (
        <div className="card__title-row">
          {accordion ? (
            <Button variant="bare" className="card__toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
              {open ? <CaretDownIcon weight="fill" aria-hidden /> : <CaretRightIcon weight="fill" aria-hidden />}
              {heading}
            </Button>
          ) : (
            heading
          )}
          {expanded ? titleButtons : <Label className="card__summary">{accordion.summary}</Label>}
        </div>
      )}
      {expanded && <div className="card__body">{children}</div>}
      {expanded && footer && <div className="card__footer">{footer}</div>}
    </>
  );
  const classes = ["card", className, shownSide && "card--with-side"].filter(Boolean).join(" ");
  return (
    <div className={classes}>
      {shownSide ? (
        <>
          <div className="card__main">{content}</div>
          <div className="card__side">{side}</div>
        </>
      ) : (
        content
      )}
    </div>
  );
}
