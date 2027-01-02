import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { CaretLeftIcon, CaretRightIcon, NotePencilIcon, SmileyMehIcon } from "@phosphor-icons/react";
import { PartCard } from "./PartCard";
import { Button } from "../../components/Button";
import { Label } from "../../components/Label";

export interface TrackPart {
  name: string;
  meta: string;
}

interface LoadedPartsProps {
  parts: TrackPart[];
  pedalCount: number;
  onEditSelection: () => void;
  editEnabled: boolean;
}

export function LoadedParts({ parts, pedalCount, onEditSelection, editEnabled }: LoadedPartsProps) {
  const cardsRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const hasParts = parts.length > 0;

  const measure = useCallback(() => {
    const cards = cardsRef.current;
    if (!cards) return;
    setCanScrollLeft(cards.scrollLeft > 0);
    setCanScrollRight(cards.scrollLeft + cards.clientWidth < cards.scrollWidth);
  }, []);

  useLayoutEffect(() => {
    const cards = cardsRef.current;
    if (!cards) return;
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(cards);
    return () => observer.disconnect();
  }, [hasParts, parts, measure]);

  function scrollParts(direction: 1 | -1) {
    const cards = cardsRef.current;
    if (!cards) return;
    cards.scrollBy({ left: direction * cards.clientWidth, behavior: "smooth" });
  }

  return (
    <div className="loaded-parts">
      <div className="loaded-parts__head">
        <Label className="card__title">LOADED PARTS</Label>
        <Button
          variant="icon"
          subtle
          disabled={!editEnabled}
          onClick={onEditSelection}
          title="Edit Selection"
          aria-label="Edit Selection"
        >
          <NotePencilIcon weight="fill" />
        </Button>
      </div>
      {hasParts ? (
        <div className="loaded-parts__strip">
          <Button
            variant="icon"
            subtle
            disabled={!canScrollLeft}
            onClick={() => scrollParts(-1)}
            aria-label="Scroll parts left"
            title="Scroll left"
          >
            <CaretLeftIcon weight="fill" />
          </Button>
          <div ref={cardsRef} className="loaded-parts__cards" onScroll={measure}>
            {parts.map((p, i) => (
              <PartCard key={i} title={p.name} meta={p.meta} />
            ))}
            <PartCard title="Pedal" meta={`${pedalCount} events`} />
          </div>
          <Button
            variant="icon"
            subtle
            disabled={!canScrollRight}
            onClick={() => scrollParts(1)}
            aria-label="Scroll parts right"
            title="Scroll right"
          >
            <CaretRightIcon weight="fill" />
          </Button>
        </div>
      ) : (
        <div className="loaded-parts__empty">
          <SmileyMehIcon weight="fill" />
          <Label className="loaded-parts__placeholder">No file loaded.</Label>
        </div>
      )}
    </div>
  );
}
