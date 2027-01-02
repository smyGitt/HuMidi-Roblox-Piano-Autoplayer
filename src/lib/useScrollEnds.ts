import { useCallback, useLayoutEffect, useState } from "react";

interface Ends {
  atStart: boolean;
  atEnd: boolean;
}

const BOTH_ENDS: Ends = { atStart: true, atEnd: true };

function measureEnds(strip: HTMLElement): Ends {
  return {
    atStart: strip.scrollLeft < 1,
    atEnd: strip.scrollLeft + strip.clientWidth >= strip.scrollWidth - 1,
  };
}

export interface ScrollEnds extends Ends {
  ref: (strip: HTMLElement | null) => void;
  onScroll: () => void;
  scrollPage: (direction: 1 | -1) => void;
}

export function useScrollEnds(layout: unknown): ScrollEnds {
  const [strip, setStrip] = useState<HTMLElement | null>(null);
  const [ends, setEnds] = useState<Ends>(BOTH_ENDS);
  const measure = useCallback(() => {
    setEnds((prev) => {
      const next = strip ? measureEnds(strip) : BOTH_ENDS;
      return prev.atStart === next.atStart && prev.atEnd === next.atEnd ? prev : next;
    });
  }, [strip]);

  useLayoutEffect(() => {
    measure();
    if (!strip || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(strip);
    return () => observer.disconnect();
  }, [strip, layout, measure]);

  const scrollPage = useCallback(
    (direction: 1 | -1) => {
      strip?.scrollBy({ left: direction * strip.clientWidth, behavior: "smooth" });
    },
    [strip],
  );
  return { ...ends, ref: setStrip, onScroll: measure, scrollPage };
}
