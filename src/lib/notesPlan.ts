export type NotesPlan = "compile" | "recompile" | "skip";

export type SelectedInfo = readonly [number, string];

export function sameSelection(a: readonly SelectedInfo[], b: readonly SelectedInfo[]): boolean {
  return a.length === b.length && a.every(([index, role], i) => index === b[i][0] && role === b[i][1]);
}

export interface NotesPlanInput {
  compiled: boolean;
  sameParts: boolean;
  dirty: boolean;
  recompileIfDirty: boolean;
}

export function planNotes({ compiled, sameParts, dirty, recompileIfDirty }: NotesPlanInput): NotesPlan {
  if (!compiled || !sameParts) return "compile";
  return recompileIfDirty && dirty ? "recompile" : "skip";
}
