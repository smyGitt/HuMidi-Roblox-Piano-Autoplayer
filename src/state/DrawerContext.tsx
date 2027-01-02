import { createContext, useContext, type ReactNode } from "react";
import type { DrawerStack } from "../lib/drawerStack";
import type { LoadFlowApi } from "../lib/useLoadFlow";

export interface DrawerState {
  stack: DrawerStack;
  setStack: (update: (stack: DrawerStack) => DrawerStack) => void;
  loadFlow?: LoadFlowApi;
  layer?: HTMLElement | null;
}

const DrawerContext = createContext<DrawerState | null>(null);

export function DrawerProvider({ value, children }: { value: DrawerState; children: ReactNode }) {
  return <DrawerContext.Provider value={value}>{children}</DrawerContext.Provider>;
}

export function useDrawerState(): DrawerState | null {
  return useContext(DrawerContext);
}
