import { useState } from "react";
import type { KeyboardEvent } from "react";
import { Label } from "../../components/Label";
import { NumberInput } from "../../components/Field";
import { tempoSummary } from "./sectionSummaries";

const MIN_TEMPO_PERCENT = 10;
const MAX_TEMPO_PERCENT = 500;
const PERCENT = 100;
const BPM_DECIMALS = 1;
const PERCENT_DECIMALS = 4;
const BPM_STEP = 0.1;
const NO_BPM_PLACEHOLDER = "--";
const NO_DRAFT = "";

function roundTo(value: number, decimals: number): number {
  return Number(value.toFixed(decimals));
}

function bpmText(bpm: number): string {
  return bpm > 0 ? String(roundTo(bpm, BPM_DECIMALS)) : NO_DRAFT;
}

function percentFor(draft: string, baseBpm: number): number | null {
  const target = Number(draft);
  if (draft === NO_DRAFT || !Number.isFinite(target) || target <= 0 || baseBpm <= 0) return null;
  const percent = roundTo((target / baseBpm) * PERCENT, PERCENT_DECIMALS);
  return percent >= MIN_TEMPO_PERCENT && percent <= MAX_TEMPO_PERCENT ? percent : null;
}

interface TempoCardProps {
  tempo: number;
  originalBpm: number;
  sheetBpm: number;
  onTempoChange: (tempo: number) => void;
}

export function TempoCard({ tempo, originalBpm, sheetBpm, onTempoChange }: TempoCardProps) {
  const [draft, setDraft] = useState(NO_DRAFT);
  const baseBpm = originalBpm > 0 ? originalBpm : sheetBpm;
  const hasSong = baseBpm > 0;
  const currentText = bpmText((baseBpm * tempo) / PERCENT);
  const invalid = draft !== NO_DRAFT && percentFor(draft, baseBpm) === null;

  function commit() {
    if (!hasSong) return;
    const percent = percentFor(draft, baseBpm);
    if (percent === null) return;
    onTempoChange(percent);
    setDraft(NO_DRAFT);
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter") commit();
    else if (e.key === "Escape") setDraft(NO_DRAFT);
  }

  return (
    <section className="pedal-section">
      <Label className="pedal-section__title">TEMPO</Label>
      <label className="control-row tempo-card__stat">
        <span className="tempo-card__label">Original BPM</span>
        <NumberInput
          className="tempo-card__value"
          disabled={originalBpm <= 0}
          readOnly
          placeholder={NO_BPM_PLACEHOLDER}
          value={bpmText(originalBpm)}
        />
      </label>
      <label className="control-row tempo-card__stat">
        <span className="tempo-card__label">Current BPM</span>
        <NumberInput
          className="tempo-card__value"
          disabled={!hasSong}
          readOnly
          placeholder={NO_BPM_PLACEHOLDER}
          value={currentText}
        />
      </label>
      <label className="control-row tempo-card__stat">
        <span className="tempo-card__label">New BPM</span>
        <NumberInput
          className="tempo-card__value"
          disabled={!hasSong}
          step={BPM_STEP}
          placeholder={hasSong ? currentText : NO_BPM_PLACEHOLDER}
          aria-invalid={invalid}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={onKeyDown}
        />
      </label>
    </section>
  );
}
