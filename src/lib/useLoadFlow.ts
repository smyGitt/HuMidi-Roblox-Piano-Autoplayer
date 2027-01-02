import { useRef, useState } from "react";
import type { DrawerStack } from "./drawerStack";
import { flowStack, isEarlierStep, isLastStep, nextStep, previousStep, type FlowStep } from "./loadFlow";
import {
  initialPartRows,
  patchPartRow,
  selectionFromRows,
  type HandRole,
  type PartRowState,
  type PartRows,
  type TrackRow,
} from "./partSelection";

export interface LoadFlowState {
  step: FlowStep;
  tracks: TrackRow[];
  rows: PartRows;
}

export interface LoadFlowApi {
  flow: LoadFlowState | null;
  pending: boolean;
  finishLabel: string | null;
  setFinishLabel: (label: string | null) => void;
  expect: () => void;
  dismiss: () => void;
  startIfExpected: (tracks: TrackRow[]) => boolean;
  next: () => void;
  back: () => void;
  goTo: (step: FlowStep) => void;
  cancel: () => void;
  setRow: (index: number, patch: Partial<PartRowState>) => void;
}

interface UseLoadFlowOptions {
  setStack: (update: (stack: DrawerStack) => DrawerStack) => void;
  onFinish: (selection: { index: number; role: HandRole }[]) => void;
  onCancel: () => void;
  onPartsConfirmed?: (selection: { index: number; role: HandRole }[]) => void;
}

export function useLoadFlow({ setStack, onFinish, onCancel, onPartsConfirmed }: UseLoadFlowOptions): LoadFlowApi {
  const [flow, setFlow] = useState<LoadFlowState | null>(null);
  const expectedRef = useRef(false);
  const [pending, setPending] = useState(false);
  const [finishLabel, setFinishLabel] = useState<string | null>(null);

  function show(step: FlowStep) {
    setStack(() => flowStack(step));
  }

  function close() {
    setFlow(null);
    setStack(() => []);
  }

  function expect() {
    expectedRef.current = true;
    setPending(true);
  }

  function dismiss() {
    expectedRef.current = false;
    setPending(false);
  }

  function startIfExpected(tracks: TrackRow[]): boolean {
    if (!expectedRef.current) return false;
    expectedRef.current = false;
    setPending(false);
    setFlow({ step: "parts", tracks, rows: initialPartRows(tracks) });
    show("parts");
    return true;
  }

  function moveTo(step: FlowStep | null) {
    if (!flow || step === null) return;
    setFlow({ ...flow, step });
    show(step);
  }

  function goTo(step: FlowStep) {
    if (flow && isEarlierStep(step, flow.step)) moveTo(step);
  }

  function next() {
    if (!flow) return;
    if (isLastStep(flow.step)) {
      const selection = selectionFromRows(flow.tracks, flow.rows);
      close();
      onFinish(selection);
      return;
    }
    if (flow.step === "parts") onPartsConfirmed?.(selectionFromRows(flow.tracks, flow.rows));
    moveTo(nextStep(flow.step));
  }

  function back() {
    if (flow) moveTo(previousStep(flow.step));
  }

  function cancel() {
    if (!flow) return;
    close();
    onCancel();
  }

  function setRow(index: number, patch: Partial<PartRowState>) {
    setFlow((current) => (current ? { ...current, rows: patchPartRow(current.rows, index, patch) } : current));
  }

  return { flow, pending, finishLabel, setFinishLabel, expect, dismiss, startIfExpected, next, back, goTo, cancel, setRow };
}
