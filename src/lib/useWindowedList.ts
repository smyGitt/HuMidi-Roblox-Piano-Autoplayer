import { useCallback, useLayoutEffect, useState } from "react";
import { windowRange, type WindowRange } from "./windowRange";

const OVERSCAN_ROWS = 6;
const UNMEASURED_ROWS = 40;
const ROW_SELECTOR = ".folder-row";

interface Metrics {
  pitch: number;
  gap: number;
  viewport: number;
  scrollTop: number;
}

const UNMEASURED: Metrics = { pitch: 0, gap: 0, viewport: 0, scrollTop: 0 };

function pixels(value: string): number {
  return Number.parseFloat(value) || 0;
}

function measureArea(area: HTMLElement): Metrics {
  const list = area.firstElementChild;
  const row = list?.querySelector(ROW_SELECTOR);
  if (!(list instanceof HTMLElement) || !(row instanceof HTMLElement)) {
    return { ...UNMEASURED, viewport: area.clientHeight, scrollTop: area.scrollTop };
  }
  const gap = pixels(getComputedStyle(list).rowGap);
  return { pitch: row.offsetHeight + gap, gap, viewport: area.clientHeight, scrollTop: area.scrollTop };
}

export interface WindowedList extends WindowRange {
  areaRef: (area: HTMLDivElement | null) => void;
  onScroll: () => void;
  beforeSpace: number;
  afterSpace: number;
}

export function useWindowedList(count: number, enabled: boolean, layout: string): WindowedList {
  const [area, setArea] = useState<HTMLDivElement | null>(null);
  const [metrics, setMetrics] = useState<Metrics>(UNMEASURED);
  const measure = useCallback(() => {
    if (area) setMetrics(measureArea(area));
  }, [area]);

  useLayoutEffect(() => {
    if (!area || !enabled) return;
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(area);
    return () => observer.disconnect();
  }, [area, enabled, layout, count, measure]);

  const range = windowRange({
    scrollTop: metrics.scrollTop,
    viewport: metrics.viewport,
    pitch: metrics.pitch,
    count,
    overscan: OVERSCAN_ROWS,
    unmeasuredRows: UNMEASURED_ROWS,
  });
  const space = (rows: number) => (rows > 0 ? Math.max(0, rows - metrics.gap) : 0);
  return { ...range, areaRef: setArea, onScroll: measure, beforeSpace: space(range.before), afterSpace: space(range.after) };
}
