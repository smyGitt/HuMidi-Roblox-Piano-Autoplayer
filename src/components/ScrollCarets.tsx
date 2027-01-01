import { CaretLeftIcon, CaretRightIcon } from "@phosphor-icons/react";
import type { ScrollEnds } from "../lib/useScrollEnds";
import { Button } from "./Button";

interface ScrollCaretsProps {
  strip: ScrollEnds;
  leftLabel: string;
  rightLabel: string;
  className?: string;
}

export function ScrollCarets({ strip, leftLabel, rightLabel, className = "" }: ScrollCaretsProps) {
  return (
    <>
      <Button variant="icon" className={`scroll-caret scroll-caret--left ${className}`} aria-label={leftLabel} disabled={strip.atStart} onClick={() => strip.scrollPage(-1)}>
        <CaretLeftIcon weight="regular" />
      </Button>
      <Button variant="icon" className={`scroll-caret scroll-caret--right ${className}`} aria-label={rightLabel} disabled={strip.atEnd} onClick={() => strip.scrollPage(1)}>
        <CaretRightIcon weight="regular" />
      </Button>
    </>
  );
}
