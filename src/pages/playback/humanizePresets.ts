import type { Parser } from "../../state/persistedParsers";
import { DEFAULT_CONFIG, type PlaybackConfig } from "./types";

export const HUMANIZE_SETTING_KEYS = [
  "simulate_hands",
  "enable_chord_roll",
  "vary_timing",
  "timing_variance",
  "vary_articulation",
  "articulation",
  "enable_tempo_sway",
  "tempo_sway_intensity",
  "invert_tempo_sway",
  "enable_drift_correction",
  "drift_decay_factor",
  "enable_mistakes",
  "mistake_chance",
] as const;

export type HumanizeSettingKey = (typeof HUMANIZE_SETTING_KEYS)[number];
export type HumanizeSettings = Pick<PlaybackConfig, HumanizeSettingKey>;

export interface UserPreset {
  name: string;
  settings: HumanizeSettings;
}

export const HUMANIZE_PRESETS = ["Off", "Noob", "Average", "Pro"] as const;
export type HumanizePresetName = (typeof HUMANIZE_PRESETS)[number];

export const CUSTOM_PRESET = "Custom";
export const PRESET_NAME_MAX_LENGTH = 24;
export const MISTAKE_CHANCE_MAX = 5;

const SWITCHED_VALUES: ReadonlyArray<readonly [HumanizeSettingKey, HumanizeSettingKey]> = [
  ["vary_timing", "timing_variance"],
  ["vary_articulation", "articulation"],
  ["enable_tempo_sway", "tempo_sway_intensity"],
  ["enable_drift_correction", "drift_decay_factor"],
  ["enable_mistakes", "mistake_chance"],
];

const NOOB_SETTINGS = {
  simulate_hands: true,
  enable_chord_roll: true,
  vary_timing: true,
  timing_variance: 0.03,
  vary_articulation: true,
  articulation: 85,
  enable_tempo_sway: true,
  tempo_sway_intensity: 0.04,
  invert_tempo_sway: false,
  enable_drift_correction: true,
  drift_decay_factor: 40,
  enable_mistakes: true,
  mistake_chance: 3,
};

const AVERAGE_SETTINGS = {
  simulate_hands: true,
  enable_chord_roll: true,
  vary_timing: true,
  timing_variance: 0.015,
  vary_articulation: true,
  articulation: 92,
  enable_tempo_sway: true,
  tempo_sway_intensity: 0.02,
  invert_tempo_sway: false,
  enable_drift_correction: true,
  drift_decay_factor: 25,
  enable_mistakes: true,
  mistake_chance: 1,
};

const PRO_SETTINGS = {
  simulate_hands: true,
  enable_chord_roll: true,
  vary_timing: true,
  timing_variance: 0.006,
  vary_articulation: true,
  articulation: 96,
  enable_tempo_sway: true,
  tempo_sway_intensity: 0.01,
  invert_tempo_sway: false,
  enable_drift_correction: true,
  drift_decay_factor: 10,
  enable_mistakes: false,
  mistake_chance: DEFAULT_CONFIG.mistake_chance,
};

export function pickHumanizeSettings(config: PlaybackConfig): HumanizeSettings {
  return Object.fromEntries(HUMANIZE_SETTING_KEYS.map((key) => [key, config[key]])) as HumanizeSettings;
}

const PRESET_SETTINGS: Record<HumanizePresetName, HumanizeSettings> = {
  Off: pickHumanizeSettings(DEFAULT_CONFIG),
  Noob: NOOB_SETTINGS,
  Average: AVERAGE_SETTINGS,
  Pro: PRO_SETTINGS,
};

export function presetSettings(name: HumanizePresetName): HumanizeSettings {
  return { ...PRESET_SETTINGS[name] };
}

function effectiveSettings(settings: HumanizeSettings): string {
  const effective: Record<string, boolean | number | null> = { ...settings };
  for (const [switchKey, valueKey] of SWITCHED_VALUES) {
    if (!settings[switchKey]) effective[valueKey] = null;
  }
  if (!settings.enable_tempo_sway) effective.invert_tempo_sway = null;
  return JSON.stringify(HUMANIZE_SETTING_KEYS.map((key) => effective[key]));
}

export function detectPreset(config: PlaybackConfig, userPresets: readonly UserPreset[] = []): string {
  const current = effectiveSettings(pickHumanizeSettings(config));
  const builtIn = HUMANIZE_PRESETS.find((name) => effectiveSettings(PRESET_SETTINGS[name]) === current);
  if (builtIn) return builtIn;
  const own = userPresets.find((preset) => effectiveSettings(preset.settings) === current);
  return own ? own.name : CUSTOM_PRESET;
}

function sameName(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

export function validatePresetName(name: string, userPresets: readonly UserPreset[]): string | null {
  const trimmed = name.trim();
  if (trimmed === "") return "Enter a name.";
  if (trimmed.length > PRESET_NAME_MAX_LENGTH) return `Use at most ${PRESET_NAME_MAX_LENGTH} characters.`;
  const taken = [...HUMANIZE_PRESETS, CUSTOM_PRESET, ...userPresets.map((preset) => preset.name)];
  if (taken.some((existing) => sameName(existing, trimmed))) return "That name is already used.";
  return null;
}

export function addUserPreset(
  userPresets: readonly UserPreset[],
  name: string,
  config: PlaybackConfig,
): UserPreset[] {
  return [...userPresets, { name: name.trim(), settings: pickHumanizeSettings(config) }];
}

export function removeUserPreset(userPresets: readonly UserPreset[], name: string): UserPreset[] {
  return userPresets.filter((preset) => preset.name !== name);
}

function parseSettings(raw: unknown): HumanizeSettings | undefined {
  if (typeof raw !== "object" || raw === null) return undefined;
  const record = raw as Record<string, unknown>;
  for (const key of HUMANIZE_SETTING_KEYS) {
    const value = record[key];
    if (typeof value !== typeof DEFAULT_CONFIG[key]) return undefined;
    if (typeof value === "number" && !Number.isFinite(value)) return undefined;
  }
  return pickHumanizeSettings({ ...DEFAULT_CONFIG, ...record } as PlaybackConfig);
}

export const parseUserPresets: Parser<UserPreset[]> = (raw) => {
  if (!Array.isArray(raw)) return undefined;
  const kept: UserPreset[] = [];
  for (const entry of raw) {
    if (typeof entry !== "object" || entry === null) continue;
    const { name, settings } = entry as Record<string, unknown>;
    if (typeof name !== "string") continue;
    const parsed = parseSettings(settings);
    if (!parsed || validatePresetName(name, kept) !== null) continue;
    kept.push({ name: name.trim(), settings: parsed });
  }
  return kept;
};
