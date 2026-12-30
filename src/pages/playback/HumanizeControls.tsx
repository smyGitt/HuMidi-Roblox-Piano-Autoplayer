import { useMemo } from "react";
import { Card } from "../../components/Card";
import { InfoTip } from "../../components/InfoTip";
import { ResetButton } from "../../components/ResetButton";
import { HumRow } from "./HumRow";
import { HumanizeMasterRow } from "./HumanizeMasterRow";
import { HumanizePresetsCard } from "./HumanizePresetsCard";
import { VelocityHumanizeCard } from "./VelocityHumanizeCard";
import { Checkbox } from "../../components/Field";
import { HANDS_AND_IMPERFECTION_DEFAULTS, TIMING_AND_FEEL_DEFAULTS } from "./humanizeDefaults";
import type { PlaybackConfig } from "./types";

interface HumanizeControlsProps {
  config: PlaybackConfig;
  onChange: (patch: Partial<PlaybackConfig>) => void;
}

export function HumanizeControls({ config, onChange }: HumanizeControlsProps) {
  const humanizeAll = useMemo(
    () =>
      config.vary_timing &&
      config.vary_articulation &&
      config.simulate_hands &&
      config.enable_chord_roll &&
      config.enable_tempo_sway &&
      config.enable_drift_correction &&
      config.enable_mistakes &&
      config.vary_velocity,
    [config],
  );

  function toggleAll(v: boolean) {
    onChange({
      simulate_hands: v,
      enable_chord_roll: v,
      vary_timing: v,
      vary_articulation: v,
      enable_tempo_sway: v,
      enable_drift_correction: v,
      enable_mistakes: v,
      vary_velocity: v,
    });
  }

  return (
    <>
              <HumanizePresetsCard config={config} onChange={onChange} />              <HumanizeMasterRow                humanizeAll={humanizeAll}                simulateHands={config.simulate_hands}                chordRoll={config.enable_chord_roll}                onHumanizeAllChange={toggleAll}                onSimulateHandsChange={(v) => onChange({ simulate_hands: v })}                onChordRollChange={(v) => onChange({ enable_chord_roll: v })}                onReset={() => onChange({ simulate_hands: false, enable_chord_roll: false })}              />              <Card title="TIMING & FEEL" titleButtons={<ResetButton onReset={() => onChange(TIMING_AND_FEEL_DEFAULTS)} />}>                <HumRow                  name="Vary Timing"                  desc="notes start a little early or late, like a real player"                  checked={config.vary_timing}                  onCheckedChange={(v) => onChange({ vary_timing: v })}                  min={0}                  max={0.1}                  value={config.timing_variance}                  suffix=" s"                  decimals={3}                  onValueChange={(v) => onChange({ timing_variance: v })}                />                <HumRow                  name="Vary Articulation"                  desc="some notes get held a bit longer or shorter"                  checked={config.vary_articulation}                  onCheckedChange={(v) => onChange({ vary_articulation: v })}                  min={50}                  max={100}                  value={config.articulation}                  suffix="%"                  decimals={1}                  onValueChange={(v) => onChange({ articulation: v })}                />                <HumRow                  name="Tempo Sway"                  desc="the speed drifts a little faster and slower as the song goes"                  checked={config.enable_tempo_sway}                  onCheckedChange={(v) => onChange({ enable_tempo_sway: v })}                  min={0}                  max={0.1}                  value={config.tempo_sway_intensity}                  suffix=" s"                  decimals={3}                  onValueChange={(v) => onChange({ tempo_sway_intensity: v })}                />                <div className="control-row hum-row__indent">                  <label className="check-pair__inline">                    <Checkbox                      disabled={!config.enable_tempo_sway}                      checked={config.invert_tempo_sway}                      onChange={(e) => onChange({ invert_tempo_sway: e.target.checked })}                    />                    Invert Sway                  </label>                  <InfoTip text="makes the speed changes go the opposite way" />                </div>              </Card>              <Card title="HANDS & IMPERFECTION" titleButtons={<ResetButton onReset={() => onChange(HANDS_AND_IMPERFECTION_DEFAULTS)} />}>                <HumRow                  name="Hand Drift"                  desc="your hands slowly slip out of sync with each other"                  checked={config.enable_drift_correction}                  onCheckedChange={(v) => onChange({ enable_drift_correction: v })}                  min={0}                  max={100}                  value={config.drift_decay_factor}                  suffix="%"                  decimals={1}                  onValueChange={(v) => onChange({ drift_decay_factor: v })}                />                <HumRow                  name="Mistake Chance"                  desc="once in a while a note gets missed or played wrong"                  checked={config.enable_mistakes}                  onCheckedChange={(v) => onChange({ enable_mistakes: v })}                  min={0}                  max={10}                  value={config.mistake_chance}                  suffix="%"                  decimals={1}                  onValueChange={(v) => onChange({ mistake_chance: v })}                />              </Card>
              <VelocityHumanizeCard config={config} onChange={onChange} />
    </>
  );
}
