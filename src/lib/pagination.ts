interface GridMetrics {
  columns: number;
  height: number;
  itemHeight: number;
  gap: number;
}

export function gridCapacity({ columns, height, itemHeight, gap }: GridMetrics): number | null {
  if (columns <= 0 || height <= 0 || itemHeight <= 0) return null;
  const rows = Math.max(1, Math.floor((height + gap) / (itemHeight + gap)));
  return columns * rows;
}

export function paginate<T>(all: T[], capacity: number | null, firstIndex: number) {
  const pageSize = capacity ?? Math.max(1, all.length);
  const pageCount = Math.max(1, Math.ceil(all.length / pageSize));
  const page = Math.min(Math.floor(firstIndex / pageSize), pageCount - 1);
  return { page, pageCount, pageSize, items: all.slice(page * pageSize, (page + 1) * pageSize) };
}
