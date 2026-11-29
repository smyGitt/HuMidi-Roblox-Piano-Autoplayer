import { describe, expect, it } from "vitest";
import {
  CUSTOM_PRESET,
  HUMANIZE_PRESETS,
  HUMANIZE_SETTING_KEYS,
  PRESET_NAME_MAX_LENGTH,
  addUserPreset,
  detectPreset,
  parseUserPresets,
  pickHumanizeSettings,
  presetSettings,
  removeUserPreset,
  validatePresetName,
  type UserPreset,
} from "./humanizePresets";
import { DEFAULT_CONFIG, type PlaybackConfig } from "./types";

function configWith(settings: Partial<PlaybackConfig>): PlaybackConfig {
  return { ...DEFAULT_CONFIG, ...settings };
}

describe("humanize presets", () => {
  it("lists Off, Noob, Average and Pro in that order", () => {
    expect([...HUMANIZE_PRESETS]).toEqual(["Off", "Noob", "Average", "Pro"]);
  });

  it("Custom is not one of the presets", () => {
    expect(HUMANIZE_PRESETS).not.toContain(CUSTOM_PRESET);
    expect(CUSTOM_PRESET).toBe("Custom");
  });

  it("every preset sets exactly the humanize settings and nothing else", () => {
    for (const name of HUMANIZE_PRESETS) {
      expect(Object.keys(presetSettings(name)).sort()).toEqual([...HUMANIZE_SETTING_KEYS].sort());
    }
  });

  it("Off is the app default", () => {
    for (const key of HUMANIZE_SETTING_KEYS) {
      expect(presetSettings("Off")[key]).toBe(DEFAULT_CONFIG[key]);
    }
  });

  it("the app default config is detected as Off", () => {
    expect(detectPreset(DEFAULT_CONFIG)).toBe("Off");
  });

  it("each preset is detected from its own settings", () => {
    for (const name of HUMANIZE_PRESETS) {
      expect(detectPreset(configWith(presetSettings(name)))).toBe(name);
    }
  });

  it("the presets differ from one another", () => {
    const seen = new Set(HUMANIZE_PRESETS.map((name) => JSON.stringify(presetSettings(name))));
    expect(seen.size).toBe(HUMANIZE_PRESETS.length);
  });

  it("each step up the ladder is looser: more timing, shorter notes, more sway, more mistakes", () => {
    const noob = presetSettings("Noob");
    const average = presetSettings("Average");
    const pro = presetSettings("Pro");
    expect(noob.timing_variance).toBeGreaterThan(average.timing_variance);
    expect(average.timing_variance).toBeGreaterThan(pro.timing_variance);
    expect(noob.articulation).toBeLessThan(average.articulation);
    expect(average.articulation).toBeLessThan(pro.articulation);
    expect(noob.tempo_sway_intensity).toBeGreaterThan(average.tempo_sway_intensity);
    expect(average.tempo_sway_intensity).toBeGreaterThan(pro.tempo_sway_intensity);
    expect(noob.mistake_chance).toBeGreaterThan(average.mistake_chance);
  });

  it("no preset exceeds the slider ranges of the Humanize page", () => {
    for (const name of HUMANIZE_PRESETS) {
      const s = presetSettings(name);
      expect(s.timing_variance).toBeLessThanOrEqual(0.1);
      expect(s.tempo_sway_intensity).toBeLessThanOrEqual(0.1);
      expect(s.articulation).toBeGreaterThanOrEqual(50);
      expect(s.articulation).toBeLessThanOrEqual(100);
      expect(s.drift_decay_factor).toBeLessThanOrEqual(100);
      expect(s.mistake_chance).toBeLessThanOrEqual(5);
    }
  });

  it("a config from an older version with humanization on is Custom", () => {
    expect(detectPreset(configWith({ vary_timing: true, timing_variance: 0.0123 }))).toBe(CUSTOM_PRESET);
  });

  it("changing one value of a preset makes it Custom", () => {
    const tweaked = configWith({ ...presetSettings("Average"), timing_variance: 0.016 });
    expect(detectPreset(tweaked)).toBe(CUSTOM_PRESET);
  });

  it("flipping one switch of a preset makes it Custom", () => {
    const tweaked = configWith({ ...presetSettings("Pro"), enable_mistakes: true });
    expect(detectPreset(tweaked)).toBe(CUSTOM_PRESET);
  });

  it("a slider value of a switched-off feature does not matter", () => {
    const moved = configWith({ timing_variance: 0.09, articulation: 60, mistake_chance: 4 });
    expect(detectPreset(moved)).toBe("Off");
    const proMoved = configWith({ ...presetSettings("Pro"), mistake_chance: 4 });
    expect(detectPreset(proMoved)).toBe("Pro");
  });

  it("Invert Sway only matters while Tempo Sway is on", () => {
    expect(detectPreset(configWith({ invert_tempo_sway: true }))).toBe("Off");
    expect(detectPreset(configWith({ ...presetSettings("Average"), invert_tempo_sway: true }))).toBe(CUSTOM_PRESET);
  });

  it("settings outside the humanize set never change the detected preset", () => {
    expect(detectPreset(configWith({ ...presetSettings("Noob"), tempo: 120, transpose: 3 }))).toBe("Noob");
  });
});

function userPreset(name: string, settings: Partial<PlaybackConfig> = {}): UserPreset {
  return { name, settings: pickHumanizeSettings(configWith({ ...presetSettings("Average"), ...settings })) };
}

describe("pickHumanizeSettings", () => {
  it("copies exactly the humanize settings from a config", () => {
    const picked = pickHumanizeSettings(configWith({ tempo: 130, vary_timing: true, timing_variance: 0.02 }));
    expect(Object.keys(picked).sort()).toEqual([...HUMANIZE_SETTING_KEYS].sort());
    expect(picked.vary_timing).toBe(true);
    expect(picked.timing_variance).toBe(0.02);
  });
});

describe("user presets", () => {
  it("a config matching a user preset is detected by its name", () => {
    const mine = userPreset("Mine", { timing_variance: 0.0234 });
    expect(detectPreset(configWith(mine.settings), [mine])).toBe("Mine");
  });

  it("a built-in preset wins over a user preset with the same settings", () => {
    const copy: UserPreset = { name: "Copy", settings: presetSettings("Pro") };
    expect(detectPreset(configWith(presetSettings("Pro")), [copy])).toBe("Pro");
  });

  it("with no matching preset the result is Custom", () => {
    const mine = userPreset("Mine", { timing_variance: 0.0234 });
    expect(detectPreset(configWith({ ...mine.settings, timing_variance: 0.05 }), [mine])).toBe(CUSTOM_PRESET);
  });

  it("an empty name is refused", () => {
    expect(validatePresetName("", [])).not.toBeNull();
    expect(validatePresetName("   ", [])).not.toBeNull();
  });

  it("a name over the length limit is refused and one at the limit is accepted", () => {
    expect(validatePresetName("x".repeat(PRESET_NAME_MAX_LENGTH + 1), [])).not.toBeNull();
    expect(validatePresetName("x".repeat(PRESET_NAME_MAX_LENGTH), [])).toBeNull();
  });

  it("built-in names and Custom are taken, in any letter case", () => {
    for (const name of [...HUMANIZE_PRESETS, CUSTOM_PRESET]) {
      expect(validatePresetName(name, [])).not.toBeNull();
      expect(validatePresetName(name.toUpperCase(), [])).not.toBeNull();
    }
  });

  it("an existing user preset name is taken, ignoring case and outer spaces", () => {
    const mine = userPreset("Mine");
    expect(validatePresetName(" mine ", [mine])).not.toBeNull();
    expect(validatePresetName("Other", [mine])).toBeNull();
  });

  it("adding stores the trimmed name with the config's humanize settings at the end", () => {
    const mine = userPreset("Mine");
    const config = configWith({ ...presetSettings("Noob"), tempo: 140 });
    const next = addUserPreset([mine], "  Loose  ", config);
    expect(next.map((p) => p.name)).toEqual(["Mine", "Loose"]);
    expect(next[1].settings).toEqual(pickHumanizeSettings(config));
    expect(next[1].settings).not.toHaveProperty("tempo");
  });

  it("adding does not change the list it was given", () => {
    const list = [userPreset("Mine")];
    addUserPreset(list, "Loose", DEFAULT_CONFIG);
    expect(list).toHaveLength(1);
  });

  it("removing drops only the named preset and leaves the list alone when it is unknown", () => {
    const list = [userPreset("A"), userPreset("B")];
    expect(removeUserPreset(list, "A").map((p) => p.name)).toEqual(["B"]);
    expect(removeUserPreset(list, "Z")).toEqual(list);
    expect(list).toHaveLength(2);
  });
});

describe("parseUserPresets", () => {
  it("returns nothing for a value that is not an array", () => {
    for (const raw of [undefined, null, 5, "x", {}]) {
      expect(parseUserPresets(raw)).toBeUndefined();
    }
  });

  it("round trips a saved list", () => {
    const list = [userPreset("A"), userPreset("B", { timing_variance: 0.03 })];
    expect(parseUserPresets(JSON.parse(JSON.stringify(list)))).toEqual(list);
  });

  it("drops entries with a bad name, missing settings or a wrong value type", () => {
    const good = userPreset("Good");
    const badValue = { name: "Bad", settings: { ...good.settings, timing_variance: "0.01" } };
    const missing = { name: "Missing", settings: { vary_timing: true } };
    const noName = { name: 5, settings: good.settings };
    const empty = { name: "  ", settings: good.settings };
    const notObject = 7;
    expect(parseUserPresets([good, badValue, missing, noName, empty, notObject, null])).toEqual([good]);
  });

  it("drops names that collide with built-in presets or earlier entries", () => {
    const first = userPreset("Same");
    const dup = userPreset("same");
    const builtIn = userPreset("Pro");
    expect(parseUserPresets([first, dup, builtIn])).toEqual([first]);
  });

  it("drops non-finite numbers", () => {
    const good = userPreset("Good");
    const bad = { name: "Bad", settings: { ...good.settings, timing_variance: Number.POSITIVE_INFINITY } };
    expect(parseUserPresets([bad])).toEqual([]);
  });
});
