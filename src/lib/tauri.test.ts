import { beforeEach, describe, expect, it, vi } from "vitest";
import { checkAccessibilityPermission, installAppUpdate, openAccessibilitySettings, requestAccessibilityPermission, checkSaveName, createTextSheetSong, getSongSheet, forwardKey, getSongThumbnail, setSongThumbnail, setSongThumbnailFromPngDataUrl, setSongThumbnailFromPngDataUrlForMidi, fromBackendConfig, loadSaveForEdit, readImageDataUrl, renameSong, savePlayback, startPlayback, toBackendConfig, writeTextFile, type SaveEditPlan } from "./tauri";
import { DEFAULT_CONFIG, type PlaybackConfig } from "../pages/playback/types";

const coreMocks = vi.hoisted(() => ({
  invoke: vi.fn<(command: string, args?: Record<string, unknown>) => Promise<unknown>>(),
}));

vi.mock("@tauri-apps/api/core", () => coreMocks);

beforeEach(() => {
  coreMocks.invoke.mockReset().mockResolvedValue(undefined);
});

describe("forwardKey", () => {
  it("sends the key code and direction to the forward_key command", async () => {
    await forwardKey("KeyG", true);
    expect(coreMocks.invoke).toHaveBeenCalledTimes(1);
    expect(coreMocks.invoke).toHaveBeenCalledWith("forward_key", { code: "KeyG", pressed: true });
  });

  it("sends a release as pressed false", async () => {
    await forwardKey("ControlLeft", false);
    expect(coreMocks.invoke).toHaveBeenCalledWith("forward_key", { code: "ControlLeft", pressed: false });
  });

  it("passes a backend failure on to the caller", async () => {
    coreMocks.invoke.mockRejectedValue(new Error("no backend"));
    await expect(forwardKey("KeyG", true)).rejects.toThrow("no backend");
  });
});

describe("startPlayback", () => {
  it("sends the backend config and the time to start from", async () => {
    await startPlayback(DEFAULT_CONFIG, "/songs/a.mid", 12.5);
    expect(coreMocks.invoke).toHaveBeenCalledTimes(1);
    expect(coreMocks.invoke).toHaveBeenCalledWith("start_playback", {
      config: toBackendConfig(DEFAULT_CONFIG, "/songs/a.mid"),
      startTime: 12.5,
    });
  });
});

function config(patch: Partial<PlaybackConfig> = {}): PlaybackConfig {
  return { ...DEFAULT_CONFIG, ...patch };
}

describe("toBackendConfig", () => {
  it("converts tempo from a UI percentage to the Rust multiplier", () => {
    expect(toBackendConfig(config({ tempo: 100 }), "song.mid").tempo).toBeCloseTo(1.0);
    expect(toBackendConfig(config({ tempo: 250 }), "song.mid").tempo).toBeCloseTo(2.5);
    expect(toBackendConfig(config({ tempo: 10 }), "song.mid").tempo).toBeCloseTo(0.1);
    expect(toBackendConfig(config({ tempo: 1000 }), "song.mid").tempo).toBeCloseTo(10.0);
  });

  it("converts articulation from a UI percentage to a 0-1 fraction", () => {
    expect(toBackendConfig(config({ articulation: 95 }), "song.mid").articulation).toBeCloseTo(0.95);
    expect(toBackendConfig(config({ articulation: 50 }), "song.mid").articulation).toBeCloseTo(0.5);
    expect(toBackendConfig(config({ articulation: 100 }), "song.mid").articulation).toBeCloseTo(1.0);
  });

  it("converts drift_decay_factor from a UI percentage to a 0-1 fraction", () => {
    expect(toBackendConfig(config({ drift_decay_factor: 25 }), "song.mid").drift_decay_factor).toBeCloseTo(0.25);
    expect(toBackendConfig(config({ drift_decay_factor: 0 }), "song.mid").drift_decay_factor).toBeCloseTo(0);
    expect(toBackendConfig(config({ drift_decay_factor: 100 }), "song.mid").drift_decay_factor).toBeCloseTo(1.0);
  });

  it("passes mistake_chance through unconverted (Rust divides by 100 internally)", () => {
    expect(toBackendConfig(config({ mistake_chance: 0.5 }), "song.mid").mistake_chance).toBe(0.5);
    expect(toBackendConfig(config({ mistake_chance: 10 }), "song.mid").mistake_chance).toBe(10);
  });

  it("passes timing_variance and tempo_sway_intensity through unconverted (both already in seconds)", () => {
    const c = config({ timing_variance: 0.02, tempo_sway_intensity: 0.05 });
    const backend = toBackendConfig(c, "song.mid");
    expect(backend.timing_variance).toBe(0.02);
    expect(backend.tempo_sway_intensity).toBe(0.05);
  });

  it("passes the pedal threshold curves through unconverted, including empty meaning automatic", () => {
    expect(toBackendConfig(config({ pedal_curve_on: [] }), "song.mid").pedal_curve_on).toEqual([]);
    const nodes = [{ time: 0, value: 0.62 }, { time: 5, value: 0.4 }];
    const backend = toBackendConfig(config({ pedal_curve_on: nodes, pedal_curve_off: nodes }), "song.mid");
    expect(backend.pedal_curve_on).toEqual(nodes);
    expect(backend.pedal_curve_off).toEqual(nodes);
  });

  it("passes transpose and boolean fields through unconverted", () => {
    const c = config({
      transpose: -12,
      countdown: false,
      release_pedal_on_start: true,
      simulate_hands: true,
      use_midi_pedal: true,
      invert_tempo_sway: true,
    });
    const backend = toBackendConfig(c, "song.mid");
    expect(backend.transpose).toBe(-12);
    expect(backend.countdown).toBe(false);
    expect(backend.release_pedal_on_start).toBe(true);
    expect(backend.simulate_hands).toBe(true);
    expect(backend.use_midi_pedal).toBe(true);
    expect(backend.invert_tempo_sway).toBe(true);
  });

  it("always hardcodes vary_velocity and use_ai_pedal to false regardless of frontend state", () => {
    const backend = toBackendConfig(config(), "song.mid");
    expect(backend.vary_velocity).toBe(false);
    expect(backend.use_ai_pedal).toBe(false);
  });

  it("takes midi_file from the explicit path argument, not from the config object", () => {
    expect(toBackendConfig(config({ midi_file: "wrong.mid" }), "/real/path/song.mid").midi_file).toBe(
      "/real/path/song.mid",
    );
  });

  it("round-trips every remaining field name unchanged", () => {
    const c = config({ pedal_style: "legato", pedal_before_humanize: false });
    const backend = toBackendConfig(c, "song.mid");
    expect(backend.pedal_style).toBe("legato");
    expect(backend.pedal_before_humanize).toBe(false);
  });
});

describe("fromBackendConfig", () => {
  it("converts tempo from the Rust multiplier to a UI percentage", () => {
    expect(fromBackendConfig(toBackendConfig(config({ tempo: 100 }), "a.mid")).tempo).toBe(100);
    expect(fromBackendConfig({ ...toBackendConfig(config(), "a.mid"), tempo: 2.5 }).tempo).toBe(250);
    expect(fromBackendConfig({ ...toBackendConfig(config(), "a.mid"), tempo: 0.1 }).tempo).toBe(10);
  });

  it("converts articulation and hand drift from 0-1 fractions to UI percentages", () => {
    const backend = { ...toBackendConfig(config(), "a.mid"), articulation: 0.95, drift_decay_factor: 0.25 };
    const ui = fromBackendConfig(backend);
    expect(ui.articulation).toBe(95);
    expect(ui.drift_decay_factor).toBe(25);
  });

  it("leaves no floating point noise from the conversion", () => {
    const backend = { ...toBackendConfig(config(), "a.mid"), tempo: 0.07, articulation: 0.07, drift_decay_factor: 1.07 };
    const ui = fromBackendConfig(backend);
    expect(ui.tempo).toBe(7);
    expect(ui.articulation).toBe(7);
    expect(ui.drift_decay_factor).toBe(107);
  });

  it("takes midi_file from the backend config", () => {
    expect(fromBackendConfig(toBackendConfig(config(), "/real/path/song.mid")).midi_file).toBe("/real/path/song.mid");
  });

  it("is the inverse of toBackendConfig for every field the UI has", () => {
    const nodes = [{ time: 0, value: 0.62 }, { time: 5, value: 0.4 }];
    const edited = config({
      midi_file: "/songs/a.mid",
      tempo: 107,
      transpose: -3,
      countdown: false,
      release_pedal_on_start: true,
      use_88_key_layout: true,
      pedal_style: "legato",
      pedal_curve_on: nodes,
      pedal_curve_off: nodes,
      debug_mode: true,
      simulate_hands: true,
      enable_chord_roll: true,
      vary_timing: true,
      timing_variance: 0.02,
      vary_articulation: true,
      articulation: 87.5,
      enable_drift_correction: true,
      drift_decay_factor: 33.3,
      enable_mistakes: true,
      mistake_chance: 1.5,
      enable_tempo_sway: true,
      tempo_sway_intensity: 0.05,
      invert_tempo_sway: true,
      use_midi_pedal: true,
      pedal_before_humanize: false,
    });
    expect(fromBackendConfig(toBackendConfig(edited, "/songs/a.mid"))).toEqual(edited);
    expect(fromBackendConfig(toBackendConfig(config(), ""))).toEqual(config());
  });

  it("returns exactly the fields the UI config has and none of the backend-only ones", () => {
    const ui = fromBackendConfig(toBackendConfig(config(), "a.mid"));
    expect(Object.keys(ui).sort()).toEqual(Object.keys(DEFAULT_CONFIG).sort());
  });
});

describe("loadSaveForEdit", () => {
  it("asks the load_save_for_edit command for the plan of a save file", async () => {
    const plan: SaveEditPlan = {
      midi_file: "/songs/a.mid",
      settings: toBackendConfig(DEFAULT_CONFIG, "/songs/a.mid"),
      tracks: [{ index: 1, role: "Right Hand", name: "Piano", note_count: 12 }],
      legacy_pedal_thresholds: false,
    };
    coreMocks.invoke.mockResolvedValue(plan);
    await expect(loadSaveForEdit("/saves/a.json")).resolves.toEqual(plan);
    expect(coreMocks.invoke).toHaveBeenCalledTimes(1);
    expect(coreMocks.invoke).toHaveBeenCalledWith("load_save_for_edit", { filepath: "/saves/a.json" });
  });

  it("passes a backend failure on to the caller", async () => {
    coreMocks.invoke.mockRejectedValue("The MIDI file for this save was not found: /songs/a.mid.");
    await expect(loadSaveForEdit("/saves/a.json")).rejects.toContain("was not found");
  });
});

describe("savePlayback and checkSaveName overwrite flag", () => {
  it("savePlayback sends the overwrite flag with the save name", async () => {
    await savePlayback(DEFAULT_CONFIG, "a.mid", [[0, "Right Hand"]], "a.mid", "taken", true);
    const [command, args] = coreMocks.invoke.mock.calls[0];
    expect(command).toBe("save_playback");
    expect(args).toMatchObject({ saveName: "taken", overwrite: true, originalFilename: "a.mid" });
  });

  it("savePlayback sends overwrite false when it is off", async () => {
    await savePlayback(DEFAULT_CONFIG, "a.mid", [], "a.mid", "x", false);
    expect(coreMocks.invoke.mock.calls[0][1]).toMatchObject({ overwrite: false });
  });

  it("savePlayback sends the text sheet song id only when there is one", async () => {
    await savePlayback(DEFAULT_CONFIG, "", [], "Translated sheet", "x", false, "sheet-1");
    expect(coreMocks.invoke.mock.calls[0][1]).toMatchObject({ textSheetSongId: "sheet-1" });
    coreMocks.invoke.mockClear();
    await savePlayback(DEFAULT_CONFIG, "a.mid", [], "a.mid", "x", false);
    expect(coreMocks.invoke.mock.calls[0][1]).not.toHaveProperty("textSheetSongId");
  });

  it("createTextSheetSong sends the name, the sheet text and the bpm", async () => {
    await createTextSheetSong("Nocturne", "[tu] w e", 96);
    expect(coreMocks.invoke).toHaveBeenCalledWith("create_text_sheet_song", {
      name: "Nocturne",
      sheetText: "[tu] w e",
      bpm: 96,
    });
  });

  it("getSongSheet sends the song id", async () => {
    await getSongSheet("s1");
    expect(coreMocks.invoke).toHaveBeenCalledWith("get_song_sheet", { songId: "s1" });
  });

  it("checkSaveName sends the name and the overwrite flag", async () => {
    await checkSaveName("taken", true);
    expect(coreMocks.invoke).toHaveBeenCalledWith("check_save_name", { name: "taken", overwrite: true });
  });
});

describe("writeTextFile", () => {
  it("asks the backend to write the text to the path", async () => {
    await writeTextFile("/home/me/sheet.txt", "t y u");
    expect(coreMocks.invoke).toHaveBeenCalledWith("write_text_file", { path: "/home/me/sheet.txt", contents: "t y u" });
  });
});

describe("readImageDataUrl", () => {
  it("asks the backend for the image at the path as a data URL and returns it", async () => {
    coreMocks.invoke.mockResolvedValueOnce("data:image/png;base64,AAEC");
    const url = await readImageDataUrl("C:/pics/a.png");
    expect(coreMocks.invoke).toHaveBeenCalledWith("read_image_data_url", { path: "C:/pics/a.png" });
    expect(url).toBe("data:image/png;base64,AAEC");
  });
});

describe("setSongThumbnailFromPngDataUrl", () => {
  it("sends the song id and the cropped png and returns the stored data URL", async () => {
    coreMocks.invoke.mockResolvedValueOnce("data:image/png;base64,STORED");
    expect(await setSongThumbnailFromPngDataUrl("f1", "data:image/png;base64,CROP")).toBe("data:image/png;base64,STORED");
    expect(coreMocks.invoke).toHaveBeenCalledWith("set_song_thumbnail_from_png_data_url", {
      songId: "f1",
      dataUrl: "data:image/png;base64,CROP",
    });
  });

  it("passes a refusal through", async () => {
    coreMocks.invoke.mockRejectedValueOnce("That picture is not a PNG.");
    await expect(setSongThumbnailFromPngDataUrl("f1", "x")).rejects.toBe("That picture is not a PNG.");
  });
});

describe("setSongThumbnailFromPngDataUrlForMidi", () => {
  it("sends the MIDI path and the cropped png and returns the stored data URL", async () => {
    coreMocks.invoke.mockResolvedValueOnce("data:image/png;base64,STORED");
    expect(await setSongThumbnailFromPngDataUrlForMidi("C:/m/a.mid", "data:image/png;base64,CROP")).toBe("data:image/png;base64,STORED");
    expect(coreMocks.invoke).toHaveBeenCalledWith("set_song_thumbnail_from_png_data_url_for_midi", {
      midiPath: "C:/m/a.mid",
      dataUrl: "data:image/png;base64,CROP",
    });
  });

  it("passes a refusal through", async () => {
    coreMocks.invoke.mockRejectedValueOnce("That picture is not a PNG.");
    await expect(setSongThumbnailFromPngDataUrlForMidi("m", "x")).rejects.toBe("That picture is not a PNG.");
  });
});

describe("renameSong", () => {
  it("sends the song id and the new name and returns the updated folder", async () => {
    const folder = { song_id: "f1", name: "Chopin", midi_path: null };
    coreMocks.invoke.mockResolvedValueOnce(folder);
    expect(await renameSong("f1", "Chopin")).toEqual(folder);
    expect(coreMocks.invoke).toHaveBeenCalledWith("rename_song", { songId: "f1", name: "Chopin" });
  });

  it("passes a refusal through", async () => {
    coreMocks.invoke.mockRejectedValueOnce("That name is already used.");
    await expect(renameSong("f1", "Taken")).rejects.toBe("That name is already used.");
  });
});

describe("song thumbnails", () => {
  it("getSongThumbnail asks for the thumbnail of the MIDI file and returns the data URL", async () => {
    coreMocks.invoke.mockResolvedValueOnce("data:image/png;base64,AAEC");
    expect(await getSongThumbnail("C:/m/a.mid")).toBe("data:image/png;base64,AAEC");
    expect(coreMocks.invoke).toHaveBeenCalledWith("get_song_thumbnail", { midiPath: "C:/m/a.mid" });
  });

  it("getSongThumbnail returns null when the song has none", async () => {
    coreMocks.invoke.mockResolvedValueOnce(null);
    expect(await getSongThumbnail("C:/m/a.mid")).toBeNull();
  });

  it("setSongThumbnail sends the MIDI file and the image path", async () => {
    coreMocks.invoke.mockResolvedValueOnce("data:image/png;base64,AAEC");
    expect(await setSongThumbnail("C:/m/a.mid", "C:/p/a.png")).toBe("data:image/png;base64,AAEC");
    expect(coreMocks.invoke).toHaveBeenCalledWith("set_song_thumbnail", { midiPath: "C:/m/a.mid", imagePath: "C:/p/a.png" });
  });

  it("setSongThumbnail with null asks the backend to clear it", async () => {
    coreMocks.invoke.mockResolvedValueOnce(null);
    expect(await setSongThumbnail("C:/m/a.mid", null)).toBeNull();
    expect(coreMocks.invoke).toHaveBeenCalledWith("set_song_thumbnail", { midiPath: "C:/m/a.mid", imagePath: null });
  });
});

describe("accessibility permission commands", () => {
  it("checkAccessibilityPermission returns the status the backend reports", async () => {
    coreMocks.invoke.mockResolvedValueOnce("denied");
    expect(await checkAccessibilityPermission()).toBe("denied");
    expect(coreMocks.invoke).toHaveBeenCalledWith("check_accessibility_permission");
  });

  it("checkAccessibilityPermission reports granted for a granted backend", async () => {
    coreMocks.invoke.mockResolvedValueOnce("granted");
    expect(await checkAccessibilityPermission()).toBe("granted");
  });

  it("requestAccessibilityPermission asks the backend to show the system prompt and returns the status", async () => {
    coreMocks.invoke.mockResolvedValueOnce("denied");
    expect(await requestAccessibilityPermission()).toBe("denied");
    expect(coreMocks.invoke).toHaveBeenCalledWith("request_accessibility_permission");
  });

  it("openAccessibilitySettings asks the backend to open the settings pane", async () => {
    await openAccessibilitySettings();
    expect(coreMocks.invoke).toHaveBeenCalledWith("open_accessibility_settings");
  });

  it("openAccessibilitySettings passes a backend failure on", async () => {
    coreMocks.invoke.mockRejectedValueOnce("open exited with status 1");
    await expect(openAccessibilitySettings()).rejects.toBe("open exited with status 1");
  });
});

describe("installAppUpdate", () => {
  it("sends the confirmed version to the install_app_update command", async () => {
    await installAppUpdate("v2.2.0");
    expect(coreMocks.invoke).toHaveBeenCalledTimes(1);
    expect(coreMocks.invoke).toHaveBeenCalledWith("install_app_update", { version: "v2.2.0" });
  });

  it("passes a refusal through", async () => {
    coreMocks.invoke.mockRejectedValueOnce("The update on the server is not the one you confirmed.");
    await expect(installAppUpdate("v2.2.0")).rejects.toBe("The update on the server is not the one you confirmed.");
  });
});
