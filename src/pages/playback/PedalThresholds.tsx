import { useEffect, useState } from "react";
import { ArrowClockwiseIcon, PencilSimpleIcon } from "@phosphor-icons/react";
import { Button } from "../../components/Button";
import { Label } from "../../components/Label";
import { ThresholdEditorDialog } from "../../dialogs/ThresholdEditorDialog";
import type { PedalConfidence } from "../../lib/pedalPreview";
import type { ThresholdCurves } from "../../lib/thresholdCurve";
import { ThresholdChart } from "./ThresholdChart";
import { ThresholdLegend } from "./ThresholdLegend";

const NO_SONG_REASON = "Load a song first.";

export interface PedalAiStats {
  avgDur: number;
  minDur: number;
  maxDur: number;
  pressesPerMin: number;
}

interface PedalThresholdsProps {
  hasThresholds: boolean;
  generateEnabled: boolean;
  curves: ThresholdCurves;
  stats: PedalAiStats | null;
  confidence?: PedalConfidence | null;
  onGenerate: () => void;
  onCurvesChange: (curves: ThresholdCurves) => void;
}

const SPARSE_MIN_PRESSES_PER_MIN = 3;
const SPARSE_MAX_HOLD = 12;
const SPARSE_MAX_HOLD_RATIO = 8;

function diagnose(stats: PedalAiStats): string | null {
  const isSparse =
    stats.pressesPerMin < SPARSE_MIN_PRESSES_PER_MIN ||
    stats.maxDur > SPARSE_MAX_HOLD ||
    (stats.avgDur > 0 && stats.maxDur / stats.avgDur > SPARSE_MAX_HOLD_RATIO);
  return isSparse ? "⚠ Pedal holds too long or too sparse" : null;
}

export function PedalThresholds({
  hasThresholds,
  generateEnabled,
  curves,
  stats,
  confidence = null,
  onGenerate,
  onCurvesChange,
}: PedalThresholdsProps) {
  const warning = stats ? diagnose(stats) : null;
  const blockedReason = generateEnabled ? undefined : NO_SONG_REASON;
  const [editorOpen, setEditorOpen] = useState(false);

  useEffect(() => {
    if (!confidence) setEditorOpen(false);
  }, [confidence]);

  return (
    <>
      <section className="pedal-section pedal-thresholds">
        <div className="pedal-section__head">
          <Label className="pedal-section__title">PEDAL AI THRESHOLDS</Label>
          {hasThresholds && warning && <span className="pedal-ai-card__warning">{warning}</span>}
        </div>
        <div className="pedal-thresholds__generate">
          {hasThresholds && confidence && (
            <Button
              variant="accent"
              className="pedal-edit-curves"
              onClick={() => setEditorOpen(true)}
            >
              <PencilSimpleIcon weight="regular" />
              Edit curve
            </Button>
          )}
          <Button
            className="pedal-generate"
            disabled={!generateEnabled}
            title={blockedReason}
            onClick={onGenerate}
          >
            {hasThresholds && <ArrowClockwiseIcon weight="fill" />}
            {hasThresholds ? "Regenerate" : "Generate pedal events"}
          </Button>
        </div>
        {blockedReason && <span className="pedal-thresholds__hint">{blockedReason}</span>}
        {hasThresholds && (
          <>
            {confidence && (
              <>
                <ThresholdChart confidence={confidence} curves={curves} />
                <ThresholdLegend />
              </>
            )}
          </>
        )}
      </section>
      {editorOpen && confidence && (
        <ThresholdEditorDialog
          confidence={confidence}
          curves={curves}
          onCurvesChange={onCurvesChange}
          onClose={() => setEditorOpen(false)}
        />
      )}
    </>
  );
}
