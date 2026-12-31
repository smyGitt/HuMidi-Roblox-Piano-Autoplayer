export type HandRole = "Auto-Detect" | "Left Hand" | "Right Hand";

export interface TrackRow {
  index: number;
  name: string;
  instrument: string;
  noteCount: number;
  channel: number;
}

export interface PartRowState {
  included: boolean;
  role: HandRole;
}

export type PartRows = Record<number, PartRowState>;

export const DRUM_CHANNEL = 9;

export function initialPartRows(tracks: TrackRow[]): PartRows {
  return Object.fromEntries(
    tracks.map((t) => [t.index, { included: t.channel !== DRUM_CHANNEL, role: "Auto-Detect" as HandRole }]),
  );
}

export function patchPartRow(rows: PartRows, index: number, patch: Partial<PartRowState>): PartRows {
  return { ...rows, [index]: { ...rows[index], ...patch } };
}

export function selectionFromRows(tracks: TrackRow[], rows: PartRows): { index: number; role: HandRole }[] {
  return tracks.filter((t) => rows[t.index].included).map((t) => ({ index: t.index, role: rows[t.index].role }));
}
