import { PEDAL_MAPPING, type PlaybackConfig } from "./types";

const SUMMARY_DECIMALS = 1;
const FALLBACK_PEDAL_LABEL = "PedalAI";
const OPTION_LABELS = [
  ["use_88_key_layout", "88-Key Layout"],
  ["countdown", "Countdown"],
  ["release_pedal_on_start", "Release Spacebar at Start"],
  ["debug_mode", "Debug Output"],
] as const;

function rounded(value: number): number {
  return Number(value.toFixed(SUMMARY_DECIMALS));
}

export function tempoSummary(tempo: number, originalBpm: number): string {
  const speed = `${rounded(tempo)}%`;
  return originalBpm > 0 ? `${speed}, ${rounded((originalBpm * tempo) / 100)} BPM` : speed;
}

export function performanceSummary(config: PlaybackConfig): string {
  const match = Object.entries(PEDAL_MAPPING).find(([, value]) => value === config.pedal_style);
  return `${match?.[0] ?? FALLBACK_PEDAL_LABEL}, ${config.transpose} st`;
}

export function optionsSummary(config: PlaybackConfig): string {
  const on = OPTION_LABELS.filter(([key]) => config[key]).map(([, label]) => label);
  return on.length > 0 ? on.join(", ") : "All off";
}

export function pedalAiSummary(hasThresholds: boolean): string {
  return hasThresholds ? "Generated" : "Not generated";
}

export function onCountSummary(switches: readonly boolean[]): string {
  return `${switches.filter(Boolean).length} on`;
}
