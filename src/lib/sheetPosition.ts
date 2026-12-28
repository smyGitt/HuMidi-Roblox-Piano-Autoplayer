import type { MeasureBoundary } from "./tauri";

export interface SheetStep {
  measure: number;
  /** Position inside the measure, 0 to 1. */
  offset: number;
}

/** Index of the last cursor step that has started at `time` (seconds). */
export function sheetStepAt(steps: readonly SheetStep[], boundaries: readonly MeasureBoundary[], time: number): number {
  let measure = 0;
  while (measure + 1 < boundaries.length && boundaries[measure + 1][0] <= time) measure++;
  const [start, end] = boundaries[measure] ?? [0, 0];
  const offset = end > start ? (time - start) / (end - start) : 0;
  let index = 0;
  for (let i = 0; i < steps.length; i++) {
    const step = steps[i];
    if (step.measure > measure || (step.measure === measure && step.offset > offset + 0.001)) break;
    index = i;
  }
  return index;
}
