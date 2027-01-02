export type VisualizerExtendMode = "manual" | "auto";

export interface VisualizerExtendInput {
  mode: VisualizerExtendMode;
  /** The manual choice: Extend left was picked and Retract has not been since. */
  manualExtended: boolean;
  playing: boolean;
  panelOpen: boolean;
}

// Extending only means something while the panel is shown. In AUTO the panel extends while playback runs and
// retracts when it stops or pauses; otherwise it stays as the person last left it.
export function isVisualizerExtended({ mode, manualExtended, playing, panelOpen }: VisualizerExtendInput): boolean {
  if (!panelOpen) return false;
  return mode === "auto" ? playing : manualExtended;
}

export const parseExtendMode = (raw: unknown): VisualizerExtendMode | undefined =>
  raw === "manual" || raw === "auto" ? raw : undefined;
