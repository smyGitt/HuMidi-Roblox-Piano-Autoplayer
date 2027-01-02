import { CaretRightIcon } from "@phosphor-icons/react";
import { Button } from "./Button";
import { isLastStep, type FlowStep } from "../lib/loadFlow";

export const NEXT_LABEL = "Next";
export const FINISH_LABEL = "Load and play";
export const CANCEL_LABEL = "Cancel";

interface LoadFlowFooterProps {
  step: FlowStep;
  onCancel: () => void;
  onNext: () => void;
  finishLabel?: string | null;
}

export function LoadFlowFooter({ step, onCancel, onNext, finishLabel }: LoadFlowFooterProps) {
  return (
    <>
      <Button className="drawer__cancel" onClick={onCancel}>
        {CANCEL_LABEL}
      </Button>
      <Button variant="accent" onClick={onNext}>
        {isLastStep(step) ? (
          (finishLabel ?? FINISH_LABEL)
        ) : (
          <>
            {NEXT_LABEL}
            <CaretRightIcon />
          </>
        )}
      </Button>
    </>
  );
}
