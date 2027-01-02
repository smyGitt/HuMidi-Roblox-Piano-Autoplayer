import { useMemo } from "react";
import { ToggleSwitch } from "../../components/ToggleSwitch";
import { Card } from "../../components/Card";
import { InfoTip } from "../../components/InfoTip";
import { ResetButton } from "../../components/ResetButton";
import { HumRow, HumSubRow } from "./HumRow";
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
      config.vary_chord_release &&
      config.simulate_hands &&
      config.enable_chord_roll &&
      config.enable_tempo_sway &&
      config.enable_drift_correction &&
      config.enable_mistakes &&
      config.vary_tempo &&
      config.vary_velocity,
    [config],
  );

  function toggleAll(v: boolean) {
    onChange({
      simulate_hands: v,
      enable_chord_roll: v,
      vary_timing: v,
      vary_articulation: v,
      vary_chord_release: v,
      enable_tempo_sway: v,
      enable_drift_correction: v,
      enable_mistakes: v,
      vary_tempo: v,
      vary_velocity: v,
    });
  }

  return (
    <>
              <HumanizePresetsCard config={config} onChange={onChange} />              <HumanizeMasterRow                humanizeAll={humanizeAll}                simulateHands={config.simulate_hands}                chordRoll={config.enable_chord_roll}                onHumanizeAllChange={toggleAll}                onSimulateHandsChange={(v) => onChange({ simulate_hands: v })}                onChordRollChange={(v) => onChange({ enable_chord_roll: v })}                onReset={() => onChange({ simulate_hands: false, enable_chord_roll: false })}              />              <Card title="TIMING & FEEL" titleButtons={<ResetButton onReset={() => onChange(TIMING_AND_FEEL_DEFAULTS)} />}>
                <div className="control-row">
                  <ToggleSwitch
                    checked={config.random_accuracy}
                    onChange={(v) => onChange({ random_accuracy: v })}
                    label="Random Accuracy"
                  />
                  <InfoTip text="gives Vary Timing, Vary Articulation and Vary Velocity two handles; every chord uses a random amount between them" />
                </div>                <HumRow                  name="Vary Timing"                  desc="notes start a little early or late, like a real player"                  checked={config.vary_timing}                  onCheckedChange={(v) => onChange({ vary_timing: v })}                  min={0}                  max={0.1}                  value={config.timing_variance}                  suffix=" s"                  decimals={3}                  onValueChange={(v) => onChange({ timing_variance: v })}
                  range={
                    config.random_accuracy
                      ? {
                          low: config.timing_variance_min,
                          onChange: (low, high) => onChange({ timing_variance_min: low, timing_variance: high }),
                        }
                      : undefined
                  }                />                <HumRow                  name="Vary Articulation"                  desc="some notes get held a bit longer or shorter"                  checked={config.vary_articulation}                  onCheckedChange={(v) => onChange({ vary_articulation: v })}                  min={50}                  max={100}                  value={config.articulation}                  suffix="%"                  decimals={1}                  onValueChange={(v) => onChange({ articulation: v })}
                  range={
                    config.random_accuracy
                      ? {
                          low: config.articulation_min,
                          onChange: (low, high) => onChange({ articulation_min: low, articulation: high }),
                        }
                      : undefined
                  }                />                <HumRow                  name="Chord Release"                  desc="chords and held notes lose a little of their tail, as if a hand were already letting go to move on; bigger, wider and longer-held notes lose more"                  checked={config.vary_chord_release}                  onCheckedChange={(v) => onChange({ vary_chord_release: v })}                  min={0}                  max={90}                  value={config.chord_release}                  suffix="%"                  decimals={1}                  onValueChange={(v) => onChange({ chord_release: v })}
                  range={
                    config.random_accuracy
                      ? {
                          low: config.chord_release_min,
                          onChange: (low, high) => onChange({ chord_release_min: low, chord_release: high }),
                        }
                      : undefined
                  }                />                <HumRow
                  name="Vary Tempo"
                  desc="the speed never holds still: it glides to a new value between the two handles every couple of seconds (minus is slower, plus is faster)"
                  checked={config.vary_tempo}
                  onCheckedChange={(v) => onChange({ vary_tempo: v })}
                  min={-10}
                  max={10}
                  value={config.tempo_vary_max}
                  suffix="%"
                  decimals={1}
                  onValueChange={(v) => onChange({ tempo_vary_max: v })}
                  range={{
                    low: config.tempo_vary_min,
                    onChange: (low, high) => onChange({ tempo_vary_min: low, tempo_vary_max: high }),
                  }}
                />
                <HumRow                  name="Tempo Sway"                  desc="the speed drifts a little faster and slower as the song goes"                  checked={config.enable_tempo_sway}                  onCheckedChange={(v) => onChange({ enable_tempo_sway: v })}                  min={0}                  max={0.1}                  value={config.tempo_sway_intensity}                  suffix=" s"                  decimals={3}                  onValueChange={(v) => onChange({ tempo_sway_intensity: v })}                />                <div className="control-row hum-row__indent">                  <label className="check-pair__inline">                    <Checkbox                      disabled={!config.enable_tempo_sway}                      checked={config.invert_tempo_sway}                      onChange={(e) => onChange({ invert_tempo_sway: e.target.checked })}                    />                    Invert Sway                  </label>                  <InfoTip text="makes the speed changes go the opposite way" />                </div>              </Card>              <Card title="HANDS & IMPERFECTION" titleButtons={<ResetButton onReset={() => onChange(HANDS_AND_IMPERFECTION_DEFAULTS)} />}>                <HumRow                  name="Hand Drift"                  desc="your hands slowly slip out of sync with each other"                  checked={config.enable_drift_correction}                  onCheckedChange={(v) => onChange({ enable_drift_correction: v })}                  min={0}                  max={100}                  value={config.drift_decay_factor}                  suffix="%"                  decimals={1}                  onValueChange={(v) => onChange({ drift_decay_factor: v })}                />                <HumRow                  name="Mistake Chance"                  desc="once in a while a note gets missed or played wrong"                  checked={config.enable_mistakes}                  onCheckedChange={(v) => onChange({ enable_mistakes: v })}                  min={0}                  max={10}                  value={config.mistake_chance}                  suffix="%"                  decimals={1}                  onValueChange={(v) => onChange({ mistake_chance: v })}                />
                <HumSubRow
                  name="Speed Effect"
                  desc="how much fast passages raise the chance and slow ones lower it; follows the song's tempo"
                  disabled={!config.enable_mistakes}
                  min={0}
                  max={100}
                  value={config.mistake_speed}
                  suffix={"%"}
                  onChange={(v) => onChange({ mistake_speed: v })}
                />
                <HumSubRow
                  name="Repetition Help"
                  desc="how much safer a figure gets once the hand has been repeating it"
                  disabled={!config.enable_mistakes}
                  min={0}
                  max={100}
                  value={config.mistake_repeat}
                  suffix={"%"}
                  onChange={(v) => onChange({ mistake_repeat: v })}
                />
                <HumSubRow
                  name="Two Hands"
                  desc="extra chance for a hand playing changing notes while the other hand is busy too"
                  disabled={!config.enable_mistakes}
                  min={0}
                  max={100}
                  value={config.mistake_hands}
                  suffix={"%"}
                  onChange={(v) => onChange({ mistake_hands: v })}
                />
                <HumSubRow
                  name="Missed Notes"
                  desc="share of mistakes that drop the note; the rest hit a wrong one"
                  disabled={!config.enable_mistakes}
                  min={0}
                  max={100}
                  value={config.mistake_skip}
                  suffix={"%"}
                  onChange={(v) => onChange({ mistake_skip: v })}
                />
                <HumSubRow
                  name="Wrong Note Reach"
                  desc="how far from the right note a wrong one can land"
                  disabled={!config.enable_mistakes}
                  min={1}
                  max={4}
                  value={config.mistake_reach}
                  suffix={" st"}
                  onChange={(v) => onChange({ mistake_reach: v })}
                />              </Card>
              <VelocityHumanizeCard config={config} onChange={onChange} />
    </>
  );
}
