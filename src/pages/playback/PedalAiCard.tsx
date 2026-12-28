import { useEffect, useState } from "react";
import { Card } from "../../components/Card";
import { ArrowClockwiseIcon, ArrowCounterClockwiseIcon, PencilSimpleIcon } from "@phosphor-icons/react";
import { Button } from "../../components/Button";
import { InfoTip } from "../../components/InfoTip";
import { ThresholdEditorDialog } from "../../dialogs/ThresholdEditorDialog";
import type { PedalConfidence } from "../../lib/pedalPreview";
import type { ThresholdCurves } from "../../lib/thresholdCurve";
import { ThresholdChart } from "./ThresholdChart";
import { ThresholdLegend } from "./ThresholdLegend";
import { pedalAiSummary } from "./sectionSummaries";

const THRESHOLDS_NOTE =
  "The On and Off thresholds set how confident the model must be before the pedal goes down and before it lifts.";

export interface PedalAiStats {
  avgDur: number;
  minDur: number;
  maxDur: number;
  pressesPerMin: number;
}

interface PedalAiCardProps {
  hasThresholds: boolean;
  generateEnabled: boolean;
  curves: ThresholdCurves;
  stats: PedalAiStats | null;
  confidence?: PedalConfidence | null;
  onGenerate: () => void;
  onCurvesChange: (curves: ThresholdCurves) => void;
  onReset: () => void;
  defaultOpen?: boolean;
}

const CHATTER_MAX_PRESSES_PER_MIN = 45;
const CHATTER_MIN_AVG_HOLD = 0.25;
const CHATTER_MIN_HOLD = 0.08;
const SPARSE_MIN_PRESSES_PER_MIN = 3;
const SPARSE_MAX_HOLD = 12;
const SPARSE_MAX_HOLD_RATIO = 8;

function diagnose(stats: PedalAiStats): string | null {
  const isChattering =
    stats.pressesPerMin > CHATTER_MAX_PRESSES_PER_MIN ||
    stats.avgDur < CHATTER_MIN_AVG_HOLD ||
    stats.minDur < CHATTER_MIN_HOLD;
  if (isChattering) return "⚠ Pedal chattering detected";
  const isSparse =
    stats.pressesPerMin < SPARSE_MIN_PRESSES_PER_MIN ||
    stats.maxDur > SPARSE_MAX_HOLD ||
    (stats.avgDur > 0 && stats.maxDur / stats.avgDur > SPARSE_MAX_HOLD_RATIO);
  return isSparse ? "⚠ Pedal holds too long or too sparse" : null;
}

export function PedalAiCard({
  hasThresholds,
  generateEnabled,
  curves,
  stats,
  confidence = null,
  onGenerate,
  onCurvesChange,
  onReset,
  defaultOpen,
}: PedalAiCardProps) {
  const warning = stats ? diagnose(stats) : null;
  const [editorOpen, setEditorOpen] = useState(false);

  useEffect(() => {
    if (!confidence) setEditorOpen(false);
  }, [confidence]);

  return (
    <>
      <Card
        title="PEDAL AI THRESHOLDS"
        titleButtons={
          <>
            <InfoTip text={THRESHOLDS_NOTE} />
            {hasThresholds && (
              <>
                {warning && <span className="pedal-ai-card__warning">{warning}</span>}
                {confidence && (
                  <Button variant="icon" subtle onClick={() => setEditorOpen(true)} title="Edit curves">
                    <PencilSimpleIcon weight="fill" />
                  </Button>
                )}
                <Button variant="icon" subtle danger onClick={onReset} title="Reset">
                  <ArrowCounterClockwiseIcon weight="fill" />
                </Button>
              </>
            )}
          </>
        }
        className="pedal-ai-card"
        accordion={{ summary: pedalAiSummary(hasThresholds), defaultOpen }}
      >
        {!hasThresholds ? (
          <div className="pedal-ai-card__pre">
            <Button variant="accent" disabled={!generateEnabled} onClick={onGenerate}>
              Generate pedal events
            </Button>
          </div>
        ) : (
          <div className="pedal-ai-card__post">
            <div className="pedal-ai-card__controls">
              <div className="pedal-ai-card__side">
                {stats && (
                  <div className="pedal-ai-card__stats">
                    <span>Avg hold: {stats.avgDur.toFixed(2)}s</span>
                    <span>Min hold: {stats.minDur.toFixed(2)}s</span>
                    <span>Max hold: {stats.maxDur.toFixed(2)}s</span>
                    <span>Presses/min: {stats.pressesPerMin.toFixed(1)}</span>
                  </div>
                )}
                <Button tile onClick={onGenerate}>
                  <ArrowClockwiseIcon weight="fill" />
                  Regenerate
                </Button>
              </div>
            </div>
            {confidence && (
              <>
                <ThresholdChart confidence={confidence} curves={curves} />
                <ThresholdLegend />
              </>
            )}
          </div>
        )}
      </Card>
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
