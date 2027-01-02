interface WindowInput {
  scrollTop: number;
  viewport: number;
  pitch: number;
  count: number;
  overscan: number;
  unmeasuredRows: number;
}

export interface WindowRange {
  start: number;
  end: number;
  before: number;
  after: number;
}

export function windowRange({ scrollTop, viewport, pitch, count, overscan, unmeasuredRows }: WindowInput): WindowRange {
  if (pitch <= 0 || viewport <= 0) {
    return { start: 0, end: Math.min(count, unmeasuredRows), before: 0, after: 0 };
  }
  const top = Math.max(0, scrollTop);
  const firstVisible = Math.floor(top / pitch);
  const lastVisible = Math.ceil((top + viewport) / pitch);
  const start = Math.min(count, Math.max(0, firstVisible - overscan));
  const end = Math.min(count, lastVisible + overscan);
  return { start, end, before: start * pitch, after: (count - end) * pitch };
}
