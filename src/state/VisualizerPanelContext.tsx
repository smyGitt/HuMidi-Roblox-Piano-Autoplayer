import { createContext, useContext, type ReactNode } from "react";
import type { VisualizerExtendMode } from "../lib/visualizerExtend";

export interface VisualizerPanelState {
  open: boolean;
  toggle: () => void;
}

const CLOSED: VisualizerPanelState = { open: false, toggle: () => {} };

const VisualizerPanelContext = createContext<VisualizerPanelState>(CLOSED);

export function VisualizerPanelProvider({ value, children }: { value: VisualizerPanelState; children: ReactNode }) {
  return <VisualizerPanelContext.Provider value={value}>{children}</VisualizerPanelContext.Provider>;
}

export function useVisualizerPanel(): VisualizerPanelState {
  return useContext(VisualizerPanelContext);
}

export interface VisualizerExtendState {
  mode: VisualizerExtendMode;
  /** Whether the visualizer is covering the main window right now (already accounts for AUTO and a closed panel). */
  extended: boolean;
  /** Extends when retracted and retracts when extended. Picking it by hand leaves AUTO. */
  toggleExtend: () => void;
  toggleAuto: () => void;
}

const ORIGINAL: VisualizerExtendState = {
  mode: "manual",
  extended: false,
  toggleExtend: () => {},
  toggleAuto: () => {},
};

const VisualizerExtendContext = createContext<VisualizerExtendState>(ORIGINAL);

export function VisualizerExtendProvider({ value, children }: { value: VisualizerExtendState; children: ReactNode }) {
  return <VisualizerExtendContext.Provider value={value}>{children}</VisualizerExtendContext.Provider>;
}

export function useVisualizerExtend(): VisualizerExtendState {
  return useContext(VisualizerExtendContext);
}
