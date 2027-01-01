import type { PlaybackConfig } from "./types";
import { NumberInput } from "../../components/Field";
import { Label } from "../../components/Label";

const MIN_TRANSPOSE = -24;
const MAX_TRANSPOSE = 24;

interface PerformanceCardProps {
  config: PlaybackConfig;
  onChange: (patch: Partial<PlaybackConfig>) => void;
}

export function PerformanceCard({ config, onChange }: PerformanceCardProps) {
  return (
    <section className="pedal-section">
      <Label className="pedal-section__title">PERFORMANCE</Label>
      <div className="control-row control-row--aligned">
        <div className="control-row__label">
          <Label>Transpose</Label>
        </div>
        <NumberInput
          min={MIN_TRANSPOSE}
          max={MAX_TRANSPOSE}
          value={config.transpose}
          onChange={(e) => onChange({ transpose: Number(e.target.value) })}
        />
        <span className="control-row__suffix">st</span>
      </div>
    </section>
  );
}
