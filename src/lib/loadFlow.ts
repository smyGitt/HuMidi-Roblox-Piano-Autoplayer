import type { DrawerStack } from "./drawerStack";

export type FlowStep = "parts" | "playback" | "pedal" | "humanize";

export const FLOW_STEPS: readonly FlowStep[] = ["parts", "playback", "pedal", "humanize"];

export function nextStep(step: FlowStep): FlowStep | null {
  return FLOW_STEPS[FLOW_STEPS.indexOf(step) + 1] ?? null;
}

export function previousStep(step: FlowStep): FlowStep | null {
  return FLOW_STEPS[FLOW_STEPS.indexOf(step) - 1] ?? null;
}

export function isLastStep(step: FlowStep): boolean {
  return nextStep(step) === null;
}

export function flowStack(step: FlowStep): DrawerStack {
  return FLOW_STEPS.slice(0, FLOW_STEPS.indexOf(step) + 1);
}

export function isEarlierStep(step: FlowStep, current: FlowStep): boolean {
  return FLOW_STEPS.indexOf(step) < FLOW_STEPS.indexOf(current);
}
