/** Turns a save's stored `metadata` into labelled rows for the save info dialog. Missing values are left out. */

export interface InfoRow {
  label: string;
  value: string;
}

export interface InfoSection {
  title: string;
  rows: InfoRow[];
}

type Obj = Record<string, unknown>;

const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const num = (v: unknown): number | undefined => (typeof v === "number" && Number.isFinite(v) ? v : undefined);
const str = (v: unknown): string | undefined => (typeof v === "string" && v !== "" ? v : undefined);
const bool = (v: unknown): boolean | undefined => (typeof v === "boolean" ? v : undefined);
const yesNo = (v: boolean) => (v ? "On" : "Off");

function pushRow(rows: InfoRow[], label: string, value: string | undefined) {
  if (value !== undefined) rows.push({ label, value });
}

function formatDate(iso: unknown): string | undefined {
  const text = str(iso);
  if (!text) return undefined;
  const date = new Date(text);
  return Number.isNaN(date.getTime()) ? text : date.toLocaleString();
}

function round(value: number): string {
  return String(Math.round(value * 1000) / 1000);
}

const SETTINGS_SHOWN = new Set([
  "midi_file", "debug_mode", "pedal_curve_on", "pedal_curve_off", "tempo", "transpose", "countdown",
  "release_pedal_on_start", "use_88_key_layout", "pedal_style", "use_midi_pedal", "use_ai_pedal",
  "pedal_before_humanize", "simulate_hands", "vary_velocity", "enable_chord_roll", "vary_timing",
  "timing_variance", "vary_articulation", "articulation", "enable_drift_correction", "drift_decay_factor",
  "enable_mistakes", "mistake_chance", "enable_tempo_sway", "tempo_sway_intensity", "invert_tempo_sway",
]);

const METADATA_SHOWN = new Set([
  "save_id", "text_sheet_song_id", "creation_timestamp", "last_accessed", "source_midi_filename",
  "playback_settings", "track_details", "compiled_pedal_count",
]);

function plain(value: unknown): string | undefined {
  if (typeof value === "string") return value === "" ? undefined : value;
  if (typeof value === "number") return round(value);
  if (typeof value === "boolean") return yesNo(value);
  if (value === null || value === undefined) return undefined;
  const json = JSON.stringify(value);
  return json.length > 120 ? `${json.slice(0, 117)}...` : json;
}

export function buildSaveInfoSections(
  metadata: Obj,
  extra: { saveName: string; hearted: boolean; pinned: boolean },
): InfoSection[] {
  const settings = isObj(metadata.playback_settings) ? metadata.playback_settings : {};
  const parts = Array.isArray(metadata.track_details) ? metadata.track_details.filter(isObj) : [];

  const save: InfoRow[] = [{ label: "Name", value: extra.saveName }];
  pushRow(save, "Created", formatDate(metadata.creation_timestamp));
  pushRow(save, "Last used", formatDate(metadata.last_accessed));
  pushRow(save, "Original MIDI", str(metadata.source_midi_filename));
  save.push({ label: "Favourite", value: extra.hearted ? "Yes" : "No" });
  save.push({ label: "Pinned", value: extra.pinned ? "Yes" : "No" });

  const song: InfoRow[] = [];
  if (parts.length > 0) {
    song.push({ label: "Parts", value: String(parts.length) });
    song.push({ label: "Notes", value: String(parts.reduce((sum, p) => sum + (num(p.note_count) ?? 0), 0)) });
  }
  pushRow(song, "Pedal presses", num(metadata.compiled_pedal_count)?.toString());
  parts.forEach((part, i) => {
    const bits = [
      num(part.note_count) !== undefined ? `${part.note_count} notes` : undefined,
      str(part.role),
      num(part.pitch_min) !== undefined && num(part.pitch_max) !== undefined ? `pitch ${part.pitch_min}-${part.pitch_max}` : undefined,
    ].filter(Boolean);
    song.push({ label: `Part ${i + 1}: ${str(part.name) ?? "Unnamed"}`, value: bits.join(", ") || "Not saved" });
  });

  const playback: InfoRow[] = [];
  const tempo = num(settings.tempo);
  pushRow(playback, "Speed", tempo !== undefined ? `${round(tempo * 100)}%` : undefined);
  pushRow(playback, "Transpose", num(settings.transpose) !== undefined ? `${settings.transpose} semitones` : undefined);
  const flags: [string, string][] = [
    ["countdown", "Countdown"],
    ["release_pedal_on_start", "Release pedal on start"],
    ["use_88_key_layout", "88-key layout"],
    ["use_midi_pedal", "Use the MIDI's pedal"],
    ["use_ai_pedal", "AI pedal"],
    ["pedal_before_humanize", "Pedal before humanize"],
  ];
  pushRow(playback, "Pedal style", str(settings.pedal_style));
  for (const [key, label] of flags) pushRow(playback, label, bool(settings[key]) !== undefined ? yesNo(settings[key] as boolean) : undefined);
  for (const [key, label] of [["pedal_curve_on", "Pedal-down curve"], ["pedal_curve_off", "Pedal-up curve"]] as const) {
    const curve = settings[key];
    if (Array.isArray(curve) && curve.length > 0) playback.push({ label, value: `${curve.length} points` });
  }

  const humanization: InfoRow[] = [];
  const humanize = (on: unknown, label: string, amount?: unknown, amountLabel?: string) => {
    const enabled = bool(on);
    if (enabled === undefined) return;
    const value = num(amount);
    humanization.push({
      label,
      value: enabled ? (value !== undefined ? `${round(value)}${amountLabel ? ` ${amountLabel}` : ""}` : "On") : "Off",
    });
  };
  humanize(settings.vary_timing, "Vary Timing", settings.timing_variance, "variance");
  humanize(settings.vary_articulation, "Vary Articulation", settings.articulation, "amount");
  humanize(settings.vary_velocity, "Vary Velocity");
  humanize(settings.simulate_hands, "Simulate Hands");
  humanize(settings.enable_chord_roll, "Chord Roll");
  humanize(settings.enable_tempo_sway, "Tempo Sway", settings.tempo_sway_intensity, "intensity");
  pushRow(humanization, "Invert Tempo Sway", bool(settings.invert_tempo_sway) !== undefined ? yesNo(settings.invert_tempo_sway as boolean) : undefined);
  humanize(settings.enable_drift_correction, "Hand Drift", settings.drift_decay_factor, "decay");
  humanize(settings.enable_mistakes, "Mistake Chance", settings.mistake_chance, "chance");

  const other: InfoRow[] = [];
  pushRow(other, "Sheet song", str(metadata.text_sheet_song_id) ? "Yes" : undefined);
  for (const [key, value] of Object.entries(metadata)) if (!METADATA_SHOWN.has(key)) pushRow(other, key, plain(value));
  for (const [key, value] of Object.entries(settings)) if (!SETTINGS_SHOWN.has(key)) pushRow(other, key, plain(value));

  return [
    { title: "Save", rows: save },
    { title: "Song information", rows: song },
    { title: "Playback settings", rows: playback },
    { title: "Humanization", rows: humanization },
    { title: "Other", rows: other },
  ].filter((section) => section.rows.length > 0);
}
