import { ArrowLineLeftIcon, ArrowLineRightIcon } from "@phosphor-icons/react";
import { Button } from "./Button";
import { useVisualizerExtend } from "../state/VisualizerPanelContext";

export function VisualizerExtendControl() {
  const { extended, toggleExtend } = useVisualizerExtend();
  const label = extended ? "Retract visualizer" : "Extend visualizer left";
  return (
    <Button
      variant="icon"
      subtle
      glow
      size="md"
      className="visualizer-extend"
      aria-label={label}
      title={label}
      aria-pressed={extended}
      onClick={toggleExtend}
    >
      {extended ? <ArrowLineRightIcon weight="fill" /> : <ArrowLineLeftIcon weight="fill" />}
    </Button>
  );
}
