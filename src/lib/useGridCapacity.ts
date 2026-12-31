import { useCallback, useLayoutEffect, useState } from "react";
import { gridCapacity } from "./pagination";

function pixels(value: string): number {
  return Number.parseFloat(value) || 0;
}

function measureCapacity(area: HTMLElement): number | null {
  const grid = area.firstElementChild;
  const item = grid?.firstElementChild;
  if (!(grid instanceof HTMLElement) || !(item instanceof HTMLElement)) return null;
  const areaStyle = getComputedStyle(area);
  const gridStyle = getComputedStyle(grid);
  return gridCapacity({
    columns: (gridStyle.gridTemplateColumns || "").split(" ").filter(Boolean).length,
    height: area.clientHeight - pixels(areaStyle.paddingTop) - pixels(areaStyle.paddingBottom),
    itemHeight: item.offsetHeight,
    gap: pixels(gridStyle.rowGap),
  });
}

export function useGridCapacity(layout: string) {
  const [area, setArea] = useState<HTMLDivElement | null>(null);
  const [capacity, setCapacity] = useState<number | null>(null);
  const measure = useCallback(() => {
    if (area) setCapacity(measureCapacity(area));
  }, [area]);

  useLayoutEffect(() => {
    if (!area) return;
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(area);
    return () => observer.disconnect();
  }, [area, layout, measure]);

  return { areaRef: setArea, capacity };
}
