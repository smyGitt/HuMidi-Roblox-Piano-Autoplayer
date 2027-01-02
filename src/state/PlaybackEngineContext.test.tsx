import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { PlaybackConfigProvider, usePlaybackConfig } from "./PlaybackConfigContext";
import { LogProvider, useLog } from "./LogContext";
import { PlaybackEngineProvider, usePlaybackEngine, type SaveResult } from "./PlaybackEngineContext";
import { BLOCKED_INPUT_PREFIX, toBackendConfig, type SaveEditPlan } from "../lib/tauri";
import { DEFAULT_CONFIG } from "../pages/playback/types";
import { flatCurves } from "../lib/thresholdCurve";

const PEDAL_FPS = 50;
const NO_SAVED_CURVES = { pedal_curve_on: [], pedal_curve_off: [], legacy_pedal_thresholds: false };

const eventHandlers = vi.hoisted(() => new Map<string, (payload: unknown) => void>());

const tauriMocks = vi.hoisted(() => ({
  isTauri: vi.fn(() => false),
  onEvent: vi.fn((name: string, handler: (payload: unknown) => void) => {
    eventHandlers.set(name, handler);
    return Promise.resolve(() => {});
  }),
  parseMidiStructure: vi.fn(),
  compileNotes: vi.fn(),
  compileNotesFromSheet: vi.fn(),
  compilePedal: vi.fn(),
  startPlayback: vi.fn(),
  togglePause: vi.fn(),
  stopPlayback: vi.fn(),
  seekPlayback: vi.fn(),
  savePlayback: vi.fn(),
  resumeFromSave: vi.fn(),
  loadSaveForEdit: vi.fn(),
  getSaveDir: vi.fn(() => Promise.resolve(null)),
  clearLoadedSong: vi.fn(() => Promise.resolve()),
  checkAccessibilityPermission: vi.fn(() => Promise.resolve("granted")),
}));

vi.mock("../lib/tauri", async () => {
  const actual = await vi.importActual<typeof import("../lib/tauri")>("../lib/tauri");
  return { ...actual, ...tauriMocks };
});

const dialogOpen = vi.hoisted(() => vi.fn());
vi.mock("@tauri-apps/plugin-dialog", () => ({ open: dialogOpen }));

function wrapper({ children }: { children: ReactNode }) {
  return (
    <PlaybackConfigProvider>
      <LogProvider>
        <PlaybackEngineProvider>{children}</PlaybackEngineProvider>
      </LogProvider>
    </PlaybackConfigProvider>
  );
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function renderEngine() {
  return renderHook(
    () => ({ engine: usePlaybackEngine(), log: useLog(), playbackConfig: usePlaybackConfig() }),
    { wrapper },
  );
}

beforeEach(() => {
  tauriMocks.isTauri.mockReturnValue(false);
  eventHandlers.clear();
  tauriMocks.parseMidiStructure.mockReset();
  tauriMocks.compileNotes.mockReset();
  tauriMocks.compileNotesFromSheet.mockReset();
  tauriMocks.compilePedal.mockReset();
  tauriMocks.startPlayback.mockReset();
  tauriMocks.togglePause.mockReset();
  tauriMocks.stopPlayback.mockReset();
  tauriMocks.seekPlayback.mockReset();
  tauriMocks.savePlayback.mockReset();
  tauriMocks.resumeFromSave.mockReset();
  tauriMocks.loadSaveForEdit.mockReset();
  tauriMocks.getSaveDir.mockReturnValue(Promise.resolve(null));
  tauriMocks.checkAccessibilityPermission.mockReset().mockResolvedValue("granted");
  dialogOpen.mockReset();
});

afterEach(() => {
  vi.clearAllMocks();
});

describe("PlaybackEngineContext (preview mode, isTauri() = false)", () => {
  it("loadFile fabricates 3 demo tracks and logs it as preview mode", async () => {
    const { result } = renderEngine();
    await act(async () => result.current.engine.loadFile("test.mid", "test.mid"));
    expect(result.current.engine.fileName).toBe("test.mid");
    expect(result.current.engine.tracks).toHaveLength(3);
    expect(result.current.engine.tracks[2].is_drum).toBe(true);
    expect(result.current.log.entries.some((e) => e.line.includes("preview mode"))).toBe(true);
    expect(tauriMocks.parseMidiStructure).not.toHaveBeenCalled();
    expect(result.current.engine.originalBpm).toBeGreaterThan(0);
  });

  it("resumeSave logs unavailability and does not call resume_from_save", async () => {
    const { result } = renderEngine();
    let resumed: boolean | void = true;
    await act(async () => {
      resumed = await result.current.engine.resumeSave("/saves/x.json", "x");
    });
    expect(resumed).toBe(false);
    expect(result.current.log.entries.some((e) => e.line.toLowerCase().includes("unavailable"))).toBe(true);
    expect(tauriMocks.resumeFromSave).not.toHaveBeenCalled();
    expect(result.current.engine.hasCompiledPedal).toBe(false);
  });

  it("loadTranslatedSheet logs unavailability and does not call compile_notes_from_sheet", async () => {
    const { result } = renderEngine();
    await act(async () => result.current.engine.loadTranslatedSheet("a b c", 120));
    expect(result.current.log.entries.some((e) => e.line.toLowerCase().includes("unavailable"))).toBe(true);
    expect(tauriMocks.compileNotesFromSheet).not.toHaveBeenCalled();
    expect(tauriMocks.startPlayback).not.toHaveBeenCalled();
  });

  it("confirmTrackSelection sets hasCompiledNotes without calling the real compile command", async () => {
    const { result } = renderEngine();
    await act(async () => result.current.engine.loadFile("test.mid", "test.mid"));
    await act(async () => result.current.engine.confirmTrackSelection([{ index: 0, role: "Left Hand" }]));
    expect(result.current.engine.hasCompiledNotes).toBe(true);
    expect(result.current.engine.totalDuration).toBeGreaterThan(0);
    expect(result.current.engine.parts).toHaveLength(1);
    expect(result.current.engine.parts[0].meta).toContain("Left");
    expect(tauriMocks.compileNotes).not.toHaveBeenCalled();
  });

  it("generating the pedal in preview mode puts the preview curves in the config and leaves nothing to apply", async () => {
    const { result } = renderEngine();
    await act(async () => result.current.engine.loadFile("test.mid", "test.mid"));
    await act(async () => result.current.engine.confirmTrackSelection([{ index: 0, role: "Left Hand" }]));
    await act(async () => result.current.engine.generatePedal());
    expect(result.current.engine.hasCompiledPedal).toBe(true);
    expect(result.current.playbackConfig.config.pedal_curve_on.length).toBeGreaterThan(1);
    expect(result.current.engine.configDirty).toBe(false);
  });

  it("confirmTrackSelection fabricates a non-empty default measure grid in preview mode", async () => {
    const { result } = renderEngine();
    await act(async () => result.current.engine.loadFile("test.mid", "test.mid"));
    await act(async () => result.current.engine.confirmTrackSelection([{ index: 0, role: "Left Hand" }]));
    expect(result.current.engine.tempoEvents).toEqual([[0, 500_000]]);
    expect(result.current.engine.timeSignatures).toEqual([]);
    expect(result.current.engine.measureBoundaries.length).toBeGreaterThan(0);
    expect(result.current.engine.measureBoundaries[0]).toEqual([0, 2]);
  });

  it("generatePedal fabricates pedal intervals and derives non-null aiStats from them", async () => {
    const { result } = renderEngine();
    await act(async () => result.current.engine.generatePedal());
    expect(result.current.engine.hasCompiledPedal).toBe(true);
    expect(result.current.engine.pedalIntervals.length).toBeGreaterThan(0);
    expect(result.current.engine.aiStats).not.toBeNull();
    expect(result.current.engine.aiStats!.pressesPerMin).toBeGreaterThanOrEqual(0);
    expect(tauriMocks.compilePedal).not.toHaveBeenCalled();
  });

  it("play/stop/seek/togglePause mutate local state without any backend call", async () => {
    const { result } = renderEngine();
    await act(async () => result.current.engine.loadFile("test.mid", "test.mid"));
    await act(async () => result.current.engine.confirmTrackSelection([{ index: 0, role: "Left Hand" }]));
    expect(result.current.engine.isPlaying).toBe(false);
    await act(async () => result.current.engine.play());
    expect(result.current.engine.isPlaying).toBe(true);
    await act(async () => result.current.engine.togglePause());
    expect(result.current.engine.isPlaying).toBe(false);
    await act(async () => result.current.engine.seek(12));
    expect(result.current.engine.clock.time()).toBe(12);
    await act(async () => result.current.engine.stop());
    expect(result.current.engine.clock.time()).toBe(0);
    expect(tauriMocks.startPlayback).not.toHaveBeenCalled();
    expect(tauriMocks.stopPlayback).not.toHaveBeenCalled();
    expect(tauriMocks.seekPlayback).not.toHaveBeenCalled();
  });

  it("confirmTrackSelection fills playedNotes with the preview song so the visualizer has notes to draw", async () => {
    const { result } = renderEngine();
    await act(async () => result.current.engine.loadFile("test.mid", "test.mid"));
    await act(async () => result.current.engine.confirmTrackSelection([{ index: 0, role: "Left Hand" }]));
    expect(result.current.engine.playedNotes.length).toBeGreaterThan(0);
    expect(result.current.engine.clock.duration()).toBe(result.current.engine.totalDuration);
  });

  it("while playing, simulates pressed keys from the played notes at the clock's time", async () => {
    const { result } = renderEngine();
    await act(async () => result.current.engine.loadFile("test.mid", "test.mid"));
    await act(async () => result.current.engine.confirmTrackSelection([{ index: 0, role: "Left Hand" }]));
    await act(async () => result.current.engine.seek(0.1));
    expect(result.current.engine.liveKeys.snapshot().pitches.size).toBe(0);
    await act(async () => result.current.engine.play());
    expect(result.current.engine.liveKeys.snapshot().pitches.size).toBeGreaterThan(0);
    await act(async () => result.current.engine.stop());
    expect(result.current.engine.liveKeys.snapshot().pitches.size).toBe(0);
  });

  it("save() logs unavailability and resolves to an error instead of calling the backend", async () => {
    const { result } = renderEngine();
    let saveResult: SaveResult | null = null;
    await act(async () => {
      saveResult = await result.current.engine.save();
    });
    expect(saveResult).toEqual({ error: "Save unavailable outside the desktop app" });
    expect(result.current.log.entries.some((e) => e.line.toLowerCase().includes("unavailable"))).toBe(true);
    expect(tauriMocks.savePlayback).not.toHaveBeenCalled();
  });

  it("openFileBrowser logs unavailability instead of opening a dialog", async () => {
    const { result } = renderEngine();
    await act(async () => result.current.engine.openFileBrowser());
    expect(dialogOpen).not.toHaveBeenCalled();
    expect(result.current.log.entries.some((e) => e.line.toLowerCase().includes("unavailable"))).toBe(true);
  });
});

describe("PlaybackEngineContext (Tauri mode, isTauri() = true)", () => {
  beforeEach(() => {
    tauriMocks.isTauri.mockReturnValue(true);
  });

  it("loadFile calls the real parse_midi_structure command and stores its result", async () => {
    tauriMocks.parseMidiStructure.mockResolvedValue({
      tracks: [{ index: 0, name: "Melody", note_count: 50, instrument_name: "Piano", is_drum: false }],
      initial_bpm: 142.5,
    });
    const { result } = renderEngine();
    await act(async () => result.current.engine.loadFile("/real/path/song.mid", "song.mid"));
    await waitFor(() => expect(result.current.engine.tracks).toHaveLength(1));
    expect(tauriMocks.parseMidiStructure).toHaveBeenCalledWith("/real/path/song.mid");
    expect(result.current.engine.midiFilePath).toBe("/real/path/song.mid");
    expect(result.current.engine.originalBpm).toBe(142.5);
  });

  it("loadFile stops a song that is playing before loading the new one", async () => {
    tauriMocks.stopPlayback.mockResolvedValue(undefined);
    tauriMocks.parseMidiStructure.mockResolvedValue({ tracks: [], initial_bpm: 120 });
    const { result } = renderEngine();
    await waitFor(() => expect(eventHandlers.has("playback_started")).toBe(true));
    await act(async () => {
      eventHandlers.get("playback_started")?.(null);
    });
    expect(result.current.engine.isPlaying).toBe(true);
    await act(async () => result.current.engine.loadFile("/real/path/next.mid", "next.mid"));
    expect(tauriMocks.stopPlayback).toHaveBeenCalledTimes(1);
    expect(tauriMocks.stopPlayback.mock.invocationCallOrder[0]).toBeLessThan(
      tauriMocks.parseMidiStructure.mock.invocationCallOrder[0],
    );
  });

  it("loadFile does not call stop when nothing is playing", async () => {
    tauriMocks.parseMidiStructure.mockResolvedValue({ tracks: [], initial_bpm: 120 });
    const { result } = renderEngine();
    await act(async () => result.current.engine.loadFile("/real/path/next.mid", "next.mid"));
    expect(tauriMocks.stopPlayback).not.toHaveBeenCalled();
  });

  it("resumeSave stops a song that is playing before resuming the save", async () => {
    tauriMocks.stopPlayback.mockResolvedValue(undefined);
    tauriMocks.resumeFromSave.mockRejectedValue(new Error("no save"));
    const { result } = renderEngine();
    await waitFor(() => expect(eventHandlers.has("playback_started")).toBe(true));
    await act(async () => {
      eventHandlers.get("playback_started")?.(null);
    });
    await act(async () => result.current.engine.resumeSave("/saves/x.json", "x"));
    expect(tauriMocks.stopPlayback.mock.invocationCallOrder[0]).toBeLessThan(
      tauriMocks.resumeFromSave.mock.invocationCallOrder[0],
    );
  });

  it("loadFile resets originalBpm to 0 while a new file is loading, discarding the previous file's value", async () => {
    tauriMocks.parseMidiStructure.mockResolvedValue({
      tracks: [{ index: 0, name: "Melody", note_count: 50, instrument_name: "Piano", is_drum: false }],
      initial_bpm: 90,
    });
    const { result } = renderEngine();
    await act(async () => result.current.engine.loadFile("/real/path/a.mid", "a.mid"));
    expect(result.current.engine.originalBpm).toBe(90);

    tauriMocks.parseMidiStructure.mockReturnValue(new Promise(() => {}));
    act(() => {
      void result.current.engine.loadFile("/real/path/b.mid", "b.mid");
    });
    await waitFor(() => expect(result.current.engine.originalBpm).toBe(0));
  });

  it("loadFile logs a failure message when parse_midi_structure rejects, without crashing", async () => {
    tauriMocks.parseMidiStructure.mockRejectedValue(new Error("bad file"));
    const { result } = renderEngine();
    await act(async () => result.current.engine.loadFile("/real/path/broken.mid", "broken.mid"));
    expect(result.current.log.entries.some((e) => e.level === "WARN" && e.line.includes("Failed"))).toBe(true);
    expect(result.current.engine.tracks).toHaveLength(0);
  });

  it("confirmTrackSelection calls compile_notes with the converted backend config and stores real notes/duration", async () => {
    tauriMocks.parseMidiStructure.mockResolvedValue({
      tracks: [{ index: 0, name: "Melody", note_count: 50, instrument_name: "Piano", is_drum: false }],
      initial_bpm: 120,
    });
    tauriMocks.compileNotes.mockResolvedValue({
      final_notes: [{ id: 0, pitch: 60, velocity: 80, start_time: 0, duration: 1, hand: "left", original_track_index: 0, channel: 0 }],
      played_notes: [
        { id: 0, pitch: 60, velocity: 80, start_time: 0.012, duration: 1, hand: "left", original_track_index: 0, channel: 0 },
      ],
      total_dur: 12.5,
      tempo_events: [[0, 545_454]],
      time_signatures: [[0, 3, 4]],
      measure_boundaries: [[0, 1.5], [1.5, 3.0]],
    });
    const { result } = renderEngine();
    await act(async () => result.current.engine.loadFile("/real/song.mid", "song.mid"));
    await act(async () => result.current.engine.confirmTrackSelection([{ index: 0, role: "Auto-Detect" }]));
    expect(tauriMocks.compileNotes).toHaveBeenCalledTimes(1);
    const [config, midiFile, selectedTracksInfo] = tauriMocks.compileNotes.mock.calls[0];
    expect(config.tempo).toBe(100);
    expect(midiFile).toBe("/real/song.mid");
    expect(selectedTracksInfo).toEqual([[0, "Auto-Detect"]]);
    expect(result.current.engine.totalDuration).toBe(12.5);
    expect(result.current.engine.finalNotes).toHaveLength(1);
    expect(result.current.engine.playedNotes[0].start_time).toBe(0.012);
    expect(result.current.engine.hasCompiledNotes).toBe(true);
    expect(result.current.engine.tempoEvents).toEqual([[0, 545_454]]);
    expect(result.current.engine.timeSignatures).toEqual([[0, 3, 4]]);
    expect(result.current.engine.measureBoundaries).toEqual([[0, 1.5], [1.5, 3.0]]);
  });

  it("loadFile resets tempoEvents/timeSignatures/measureBoundaries from a previously compiled song", async () => {
    tauriMocks.parseMidiStructure.mockResolvedValue({
      tracks: [{ index: 0, name: "Melody", note_count: 50, instrument_name: "Piano", is_drum: false }],
      initial_bpm: 120,
    });
    tauriMocks.compileNotes.mockResolvedValue({
      final_notes: [],
      played_notes: [],
      total_dur: 1,
      tempo_events: [[0, 400_000]],
      time_signatures: [[0, 6, 8]],
      measure_boundaries: [[0, 1]],
    });
    const { result } = renderEngine();
    await act(async () => result.current.engine.loadFile("/real/a.mid", "a.mid"));
    await act(async () => result.current.engine.confirmTrackSelection([{ index: 0, role: "Auto-Detect" }]));
    expect(result.current.engine.measureBoundaries.length).toBe(1);

    await act(async () => result.current.engine.loadFile("/real/b.mid", "b.mid"));
    expect(result.current.engine.tempoEvents).toEqual([]);
    expect(result.current.engine.timeSignatures).toEqual([]);
    expect(result.current.engine.measureBoundaries).toEqual([]);
  });

  it("generatePedal calls compile_pedal and writes the returned AI thresholds back into shared PlaybackConfig", async () => {
    tauriMocks.compilePedal.mockResolvedValue({ pedal_intervals: [[0, 1], [2, 3]], curve_on: [{ time: 0, value: 0.4 }], curve_off: [{ time: 0, value: 0.6 }], confidence: [], confidence_fps: PEDAL_FPS });
    const { result } = renderEngine();
    await act(async () => result.current.engine.generatePedal());
    expect(result.current.engine.hasCompiledPedal).toBe(true);
    expect(result.current.engine.aiCurves).toEqual(flatCurves(0.4, 0.6));
    expect(result.current.playbackConfig.config.pedal_curve_on).toEqual([{ time: 0, value: 0.4 }]);
    expect(result.current.playbackConfig.config.pedal_curve_off).toEqual([{ time: 0, value: 0.6 }]);
  });

  it("a non-AI generatePedal after an AI one clears the thresholds, their default, and the compiled-pedal dirty flag", async () => {
    tauriMocks.compilePedal
      .mockResolvedValueOnce({ pedal_intervals: [[0, 1]], curve_on: [{ time: 0, value: 0.62 }], curve_off: [{ time: 0, value: 0.38 }], confidence: [], confidence_fps: PEDAL_FPS })
      .mockResolvedValueOnce({ pedal_intervals: [[0, 1]], curve_on: [], curve_off: [], confidence: [], confidence_fps: PEDAL_FPS });
    const { result } = renderEngine();
    await act(async () => result.current.engine.generatePedal());
    expect(result.current.playbackConfig.config.pedal_curve_on).toEqual([{ time: 0, value: 0.62 }]);
    await act(async () => result.current.engine.generatePedal());
    expect(result.current.engine.aiCurves).toBeNull();
    expect(result.current.engine.defaultAiCurves).toBeNull();
    expect(result.current.playbackConfig.config.pedal_curve_on).toEqual(DEFAULT_CONFIG.pedal_curve_on);
    expect(result.current.playbackConfig.config.pedal_curve_off).toEqual(DEFAULT_CONFIG.pedal_curve_off);
    expect(result.current.engine.configDirty).toBe(false);
  });

  it("generatePedal keeps the confidence curve from the backend for the threshold chart, and null when there is none", async () => {
    const curve = [0, 0.4, 0.8];
    tauriMocks.compilePedal
      .mockResolvedValueOnce({ pedal_intervals: [[0, 1]], curve_on: [{ time: 0, value: 0.6 }], curve_off: [{ time: 0, value: 0.3 }], confidence: curve, confidence_fps: PEDAL_FPS })
      .mockResolvedValueOnce({ pedal_intervals: [], curve_on: [], curve_off: [], confidence: [], confidence_fps: PEDAL_FPS });
    const { result } = renderEngine();
    expect(result.current.engine.pedalConfidence).toBeNull();
    await act(async () => result.current.engine.generatePedal());
    expect(result.current.engine.pedalConfidence).toEqual({ values: curve, fps: PEDAL_FPS });
    await act(async () => result.current.engine.generatePedal());
    expect(result.current.engine.pedalConfidence).toBeNull();
  });

  it("play() compiles pedal first if it hasn't been compiled yet, then starts playback", async () => {
    tauriMocks.compilePedal.mockResolvedValue({ pedal_intervals: [], curve_on: [], curve_off: [], confidence: [], confidence_fps: PEDAL_FPS });
    tauriMocks.startPlayback.mockResolvedValue(undefined);
    const { result } = renderEngine();
    expect(result.current.engine.hasCompiledPedal).toBe(false);
    await act(async () => result.current.engine.play());
    expect(tauriMocks.compilePedal).toHaveBeenCalledTimes(1);
    expect(tauriMocks.startPlayback).toHaveBeenCalledTimes(1);
    expect(tauriMocks.startPlayback.mock.calls[0][2]).toBe(0);
  });

  it("a blocked-input error while compiling notes stops the load, clears the song and sets the warning", async () => {
    tauriMocks.parseMidiStructure.mockResolvedValue({
      tracks: [{ index: 0, name: "Melody", note_count: 50, instrument_name: "Piano", is_drum: false }],
      initial_bpm: 120,
    });
    tauriMocks.compileNotes.mockRejectedValue(`${BLOCKED_INPUT_PREFIX}event #3 has the unknown action 'shortcut'`);
    const { result } = renderEngine();
    await act(async () => result.current.engine.loadFile("/real/song.mid", "song.mid"));
    await act(async () => result.current.engine.confirmTrackSelection([{ index: 0, role: "Auto-Detect" }]));
    expect(result.current.engine.blockedInput).toContain("event #3");
    expect(result.current.engine.hasCompiledNotes).toBe(false);
    expect(result.current.engine.fileName).toBe("");
    expect(tauriMocks.clearLoadedSong).toHaveBeenCalledTimes(1);
  });

  it("a blocked-input error while resuming a save sets the warning and leaves the loaded song alone", async () => {
    tauriMocks.resumeFromSave.mockRejectedValue(`${BLOCKED_INPUT_PREFIX}event #0 has the unknown action 'shortcut'`);
    const { result } = renderEngine();
    await act(async () => result.current.engine.resumeSave("/saves/bad.json", "bad"));
    expect(result.current.engine.blockedInput).toContain("unknown action 'shortcut'");
    expect(result.current.engine.hasCompiledNotes).toBe(false);
    expect(result.current.engine.fileName).toBe("");
  });

  it("a blocked-input error from start_playback sets the warning", async () => {
    tauriMocks.compilePedal.mockResolvedValue({ pedal_intervals: [], curve_on: [], curve_off: [], confidence: [], confidence_fps: PEDAL_FPS });
    tauriMocks.startPlayback.mockRejectedValue(`${BLOCKED_INPUT_PREFIX}event #2 sends the unknown pedal command 'enter'`);
    const { result } = renderEngine();
    await act(async () => result.current.engine.play());
    expect(result.current.engine.blockedInput).toContain("pedal command 'enter'");
  });

  it("other load errors do not raise the warning, and dismissBlockedInput clears it", async () => {
    tauriMocks.resumeFromSave.mockRejectedValue(new Error("Save file has no compiled events."));
    const { result } = renderEngine();
    await act(async () => result.current.engine.resumeSave("/saves/empty.json", "empty"));
    expect(result.current.engine.blockedInput).toBeNull();
    tauriMocks.resumeFromSave.mockRejectedValue(`${BLOCKED_INPUT_PREFIX}event #0 x`);
    await act(async () => result.current.engine.resumeSave("/saves/bad.json", "bad"));
    expect(result.current.engine.blockedInput).not.toBeNull();
    act(() => result.current.engine.dismissBlockedInput());
    expect(result.current.engine.blockedInput).toBeNull();
  });

  it("defaultAiCurves captures only the FIRST generation's thresholds, not later regenerations", async () => {
    tauriMocks.compilePedal
      .mockResolvedValueOnce({ pedal_intervals: [[0, 1]], curve_on: [{ time: 0, value: 0.62 }], curve_off: [{ time: 0, value: 0.38 }], confidence: [], confidence_fps: PEDAL_FPS })
      .mockResolvedValueOnce({ pedal_intervals: [[0, 1], [2, 3]], curve_on: [{ time: 0, value: 0.71 }], curve_off: [{ time: 0, value: 0.29 }], confidence: [], confidence_fps: PEDAL_FPS });
    const { result } = renderEngine();

    await act(async () => result.current.engine.generatePedal());
    expect(result.current.engine.defaultAiCurves).toEqual(flatCurves(0.62, 0.38));
    expect(result.current.engine.aiCurves).toEqual(flatCurves(0.62, 0.38));

    await act(async () => result.current.engine.generatePedal());
    expect(result.current.engine.aiCurves).toEqual(flatCurves(0.71, 0.29));
    expect(result.current.engine.defaultAiCurves).toEqual(flatCurves(0.62, 0.38));
  });

  it("defaultAiCurves resets on loadFile so the next song's first generation becomes the new default", async () => {
    tauriMocks.compilePedal.mockResolvedValue({ pedal_intervals: [[0, 1]], curve_on: [{ time: 0, value: 0.62 }], curve_off: [{ time: 0, value: 0.38 }], confidence: [], confidence_fps: PEDAL_FPS });
    tauriMocks.parseMidiStructure.mockResolvedValue({ tracks: [], initial_bpm: 120 });
    const { result } = renderEngine();

    await act(async () => result.current.engine.generatePedal());
    expect(result.current.engine.defaultAiCurves).toEqual(flatCurves(0.62, 0.38));

    await act(async () => result.current.engine.loadFile("/real/next.mid", "next.mid"));
    expect(result.current.engine.defaultAiCurves).toBeNull();
  });

  it("defaultAiCurves resets on resumeSave", async () => {
    tauriMocks.compilePedal.mockResolvedValue({ pedal_intervals: [[0, 1]], curve_on: [{ time: 0, value: 0.62 }], curve_off: [{ time: 0, value: 0.38 }], confidence: [], confidence_fps: PEDAL_FPS });
    tauriMocks.resumeFromSave.mockResolvedValue({
      ...NO_SAVED_CURVES,
      pedal_intervals: [],
      final_notes: [],
      played_notes: [],
      total_dur: 1,
      tempo_events: [],
      time_signatures: [],
      measure_boundaries: [],
    });
    const { result } = renderEngine();

    await act(async () => result.current.engine.generatePedal());
    expect(result.current.engine.defaultAiCurves).toEqual(flatCurves(0.62, 0.38));

    await act(async () => result.current.engine.resumeSave("/saves/song.json", "song"));
    expect(result.current.engine.defaultAiCurves).toBeNull();
  });

  it("play() skips re-compiling pedal if it's already compiled", async () => {
    tauriMocks.compilePedal.mockResolvedValue({ pedal_intervals: [[0, 1]], curve_on: [{ time: 0, value: 0.5 }], curve_off: [{ time: 0, value: 0.5 }], confidence: [], confidence_fps: PEDAL_FPS });
    tauriMocks.startPlayback.mockResolvedValue(undefined);
    const { result } = renderEngine();
    await act(async () => result.current.engine.generatePedal());
    tauriMocks.compilePedal.mockClear();
    await act(async () => result.current.engine.play());
    expect(tauriMocks.compilePedal).not.toHaveBeenCalled();
    expect(tauriMocks.startPlayback).toHaveBeenCalledTimes(1);
  });

  describe("pedal generation state", () => {
    const pedalResult = { pedal_intervals: [[0, 1]], curve_on: [], curve_off: [], confidence: [], confidence_fps: PEDAL_FPS };

    it("isGeneratingPedal is true only while compile_pedal is in flight", async () => {
      const compile = deferred<typeof pedalResult>();
      tauriMocks.compilePedal.mockReturnValue(compile.promise);
      const { result } = renderEngine();
      expect(result.current.engine.isGeneratingPedal).toBe(false);

      let running!: Promise<void>;
      act(() => {
        running = result.current.engine.generatePedal();
      });
      await waitFor(() => expect(result.current.engine.isGeneratingPedal).toBe(true));
      expect(result.current.engine.hasCompiledPedal).toBe(false);

      await act(async () => {
        compile.resolve(pedalResult);
        await running;
      });
      expect(result.current.engine.isGeneratingPedal).toBe(false);
      expect(result.current.engine.hasCompiledPedal).toBe(true);
    });

    it("isGeneratingPedal returns to false when compile_pedal rejects", async () => {
      const compile = deferred<unknown>();
      tauriMocks.compilePedal.mockReturnValue(compile.promise);
      const { result } = renderEngine();

      let running!: Promise<void>;
      act(() => {
        running = result.current.engine.generatePedal();
      });
      await waitFor(() => expect(result.current.engine.isGeneratingPedal).toBe(true));

      await act(async () => {
        compile.reject(new Error("boom"));
        await running;
      });
      expect(result.current.engine.isGeneratingPedal).toBe(false);
      expect(result.current.engine.hasCompiledPedal).toBe(false);
      expect(result.current.log.entries.some((e) => e.level === "WARN" && e.line.includes("Failed to compile pedal"))).toBe(
        true,
      );
    });

    it("a second generatePedal call while one is running is ignored and does not end the first one's spinner early", async () => {
      const compile = deferred<typeof pedalResult>();
      tauriMocks.compilePedal.mockReturnValue(compile.promise);
      const { result } = renderEngine();

      let first!: Promise<void>;
      act(() => {
        first = result.current.engine.generatePedal();
      });
      await waitFor(() => expect(result.current.engine.isGeneratingPedal).toBe(true));

      await act(async () => result.current.engine.generatePedal());
      expect(tauriMocks.compilePedal).toHaveBeenCalledTimes(1);
      expect(result.current.engine.isGeneratingPedal).toBe(true);

      await act(async () => {
        compile.resolve(pedalResult);
        await first;
      });
      expect(tauriMocks.compilePedal).toHaveBeenCalledTimes(1);
      expect(result.current.engine.isGeneratingPedal).toBe(false);
    });

    it("generatePedal can run again after a finished run, including after a failed one", async () => {
      tauriMocks.compilePedal.mockRejectedValueOnce(new Error("boom")).mockResolvedValueOnce(pedalResult);
      const { result } = renderEngine();

      await act(async () => result.current.engine.generatePedal());
      expect(result.current.engine.hasCompiledPedal).toBe(false);
      expect(result.current.engine.isGeneratingPedal).toBe(false);

      await act(async () => result.current.engine.generatePedal());
      expect(tauriMocks.compilePedal).toHaveBeenCalledTimes(2);
      expect(result.current.engine.hasCompiledPedal).toBe(true);
    });

    it("play() does nothing while a pedal generation is running, then works once it has finished", async () => {
      const compile = deferred<typeof pedalResult>();
      tauriMocks.compilePedal.mockReturnValue(compile.promise);
      tauriMocks.startPlayback.mockResolvedValue(undefined);
      const { result } = renderEngine();

      let running!: Promise<void>;
      act(() => {
        running = result.current.engine.generatePedal();
      });
      await waitFor(() => expect(result.current.engine.isGeneratingPedal).toBe(true));

      await act(async () => result.current.engine.play());
      expect(tauriMocks.compilePedal).toHaveBeenCalledTimes(1);
      expect(tauriMocks.startPlayback).not.toHaveBeenCalled();

      await act(async () => {
        compile.resolve(pedalResult);
        await running;
      });
      await act(async () => result.current.engine.play());
      expect(tauriMocks.compilePedal).toHaveBeenCalledTimes(1);
      expect(tauriMocks.startPlayback).toHaveBeenCalledTimes(1);
    });

    it("hotkey_toggle_requested during a running generation neither starts playback nor a second compile", async () => {
      const compile = deferred<typeof pedalResult>();
      tauriMocks.compilePedal.mockReturnValue(compile.promise);
      tauriMocks.startPlayback.mockResolvedValue(undefined);
      const { result } = renderEngine();
      await waitFor(() => expect(eventHandlers.has("hotkey_toggle_requested")).toBe(true));

      let running!: Promise<void>;
      act(() => {
        running = result.current.engine.generatePedal();
      });
      await waitFor(() => expect(result.current.engine.isGeneratingPedal).toBe(true));

      await act(async () => eventHandlers.get("hotkey_toggle_requested")!(null));
      expect(tauriMocks.compilePedal).toHaveBeenCalledTimes(1);
      expect(tauriMocks.startPlayback).not.toHaveBeenCalled();

      await act(async () => {
        compile.resolve(pedalResult);
        await running;
      });
    });
  });

  it("togglePause calls the real command and optimistically flips isPaused", async () => {
    tauriMocks.togglePause.mockResolvedValue(undefined);
    const { result } = renderEngine();
    expect(result.current.engine.isPaused).toBe(false);
    await act(async () => result.current.engine.togglePause());
    expect(tauriMocks.togglePause).toHaveBeenCalledTimes(1);
    expect(result.current.engine.isPaused).toBe(true);
    await act(async () => result.current.engine.togglePause());
    expect(result.current.engine.isPaused).toBe(false);
  });

  it("togglePause after the engine auto-paused at the end of the song seeks to the start before resuming", async () => {
    tauriMocks.togglePause.mockResolvedValue(undefined);
    tauriMocks.seekPlayback.mockResolvedValue(undefined);
    const { result } = renderEngine();
    await waitFor(() => expect(eventHandlers.has("auto_paused")).toBe(true));
    await act(async () => {
      eventHandlers.get("auto_paused")?.(null);
    });
    expect(result.current.engine.isPaused).toBe(true);
    await act(async () => result.current.engine.togglePause());
    expect(tauriMocks.seekPlayback).toHaveBeenCalledWith(0);
    expect(tauriMocks.togglePause).toHaveBeenCalledTimes(1);
    expect(result.current.engine.isPaused).toBe(false);
    await act(async () => result.current.engine.togglePause());
    await act(async () => result.current.engine.togglePause());
    expect(tauriMocks.seekPlayback).toHaveBeenCalledTimes(1);
  });

  it("togglePause during a normal pause does not seek", async () => {
    tauriMocks.togglePause.mockResolvedValue(undefined);
    const { result } = renderEngine();
    await act(async () => result.current.engine.togglePause());
    expect(tauriMocks.seekPlayback).not.toHaveBeenCalled();
  });

  it("stop calls the real command and resets the playback clock to the start", async () => {
    tauriMocks.stopPlayback.mockResolvedValue(undefined);
    const { result } = renderEngine();
    await act(async () => result.current.engine.clock.setDuration(60));
    await act(async () => result.current.engine.clock.report(30));
    await act(async () => result.current.engine.stop());
    expect(tauriMocks.stopPlayback).toHaveBeenCalledTimes(1);
    expect(result.current.engine.clock.time()).toBe(0);
  });

  it("seek calls the real command with the given time", async () => {
    tauriMocks.seekPlayback.mockResolvedValue(undefined);
    const { result } = renderEngine();
    await act(async () => result.current.engine.seek(17.5));
    expect(tauriMocks.seekPlayback).toHaveBeenCalledWith(17.5);
  });

  it("seek while stopped moves the clock to the chosen point", async () => {
    tauriMocks.seekPlayback.mockResolvedValue(undefined);
    const { result } = renderEngine();
    await act(async () => result.current.engine.clock.setDuration(60));
    await act(async () => result.current.engine.seek(17.5));
    expect(result.current.engine.clock.time()).toBe(17.5);
  });

  it("seek while paused moves the clock right away", async () => {
    tauriMocks.seekPlayback.mockResolvedValue(undefined);
    tauriMocks.togglePause.mockResolvedValue(undefined);
    const { result } = renderEngine();
    await waitFor(() => expect(eventHandlers.has("playback_started")).toBe(true));
    await act(async () => result.current.engine.clock.setDuration(60));
    await act(async () => eventHandlers.get("playback_started")!(null));
    await act(async () => result.current.engine.togglePause());
    await act(async () => result.current.engine.seek(42));
    expect(result.current.engine.clock.time()).toBe(42);
  });

  it("play starts from the point chosen while stopped", async () => {
    tauriMocks.seekPlayback.mockResolvedValue(undefined);
    tauriMocks.compilePedal.mockResolvedValue({ pedal_intervals: [], curve_on: [], curve_off: [], confidence: [], confidence_fps: PEDAL_FPS });
    tauriMocks.startPlayback.mockResolvedValue(undefined);
    const { result } = renderEngine();
    await act(async () => result.current.engine.clock.setDuration(60));
    await act(async () => result.current.engine.seek(17.5));
    await act(async () => result.current.engine.play());
    expect(tauriMocks.startPlayback).toHaveBeenCalledTimes(1);
    expect(tauriMocks.startPlayback.mock.calls[0][2]).toBe(17.5);
  });

  it("play after a stop starts from the beginning", async () => {
    tauriMocks.stopPlayback.mockResolvedValue(undefined);
    tauriMocks.compilePedal.mockResolvedValue({ pedal_intervals: [], curve_on: [], curve_off: [], confidence: [], confidence_fps: PEDAL_FPS });
    tauriMocks.startPlayback.mockResolvedValue(undefined);
    const { result } = renderEngine();
    await act(async () => result.current.engine.clock.setDuration(60));
    await act(async () => result.current.engine.clock.report(30));
    await act(async () => result.current.engine.stop());
    await act(async () => result.current.engine.play());
    expect(tauriMocks.startPlayback.mock.calls[0][2]).toBe(0);
  });

  it("seek moves the clock right away during playback instead of waiting for the backend's progress event", async () => {
    tauriMocks.seekPlayback.mockResolvedValue(undefined);
    const { result } = renderEngine();
    await waitFor(() => expect(eventHandlers.has("playback_started")).toBe(true));
    await act(async () => result.current.engine.clock.setDuration(60));
    await act(async () => eventHandlers.get("playback_started")!(null));
    await act(async () => result.current.engine.seek(17.5));
    expect(result.current.engine.clock.time()).toBe(17.5);
  });

  it("progress_updated events feed the playback clock", async () => {
    const { result } = renderEngine();
    await waitFor(() => expect(eventHandlers.has("progress_updated")).toBe(true));
    await act(async () => result.current.engine.clock.setDuration(60));
    await act(async () => eventHandlers.get("progress_updated")!(12.25));
    expect(result.current.engine.clock.time()).toBe(12.25);
  });

  it("visualizer_updated and pedal_updated events feed the live key store", async () => {
    const { result } = renderEngine();
    await waitFor(() => expect(eventHandlers.has("visualizer_updated")).toBe(true));
    await act(async () => eventHandlers.get("visualizer_updated")!([60, 64]));
    await act(async () => eventHandlers.get("pedal_updated")!(true));
    const snapshot = result.current.engine.liveKeys.snapshot();
    expect([...snapshot.pitches].sort()).toEqual([60, 64]);
    expect(snapshot.pedal).toBe(true);
  });

  it("save calls save_playback with the current file name and returns the output path", async () => {
    tauriMocks.savePlayback.mockResolvedValue("/saves/song_20260101_000000.json");
    const { result } = renderEngine();
    await act(async () => result.current.engine.loadFile("/real/song.mid", "song.mid"));
    let saved: SaveResult | null = null;
    await act(async () => {
      saved = await result.current.engine.save("my name");
    });
    expect(saved).toEqual({ path: "/saves/song_20260101_000000.json" });
    expect(tauriMocks.savePlayback.mock.calls[0][3]).toBe("song.mid");
    expect(tauriMocks.savePlayback.mock.calls[0][4]).toBe("my name");
  });

  it("save passes no text sheet song id for a MIDI song", async () => {
    tauriMocks.savePlayback.mockResolvedValue("/saves/a.json");
    const { result } = renderEngine();
    await act(async () => result.current.engine.loadFile("/real/song.mid", "song.mid"));
    await act(async () => {
      await result.current.engine.save("n");
    });
    expect(tauriMocks.savePlayback.mock.calls[0][6]).toBeNull();
  });

  it("a sheet loaded for a library song makes save pass that song id", async () => {
    tauriMocks.compileNotesFromSheet.mockResolvedValue({
      final_notes: [],
      played_notes: [],
      total_dur: 0.25,
      tempo_events: [],
      time_signatures: [],
      measure_boundaries: [],
    });
    tauriMocks.compilePedal.mockResolvedValue({ pedal_intervals: [], curve_on: [], curve_off: [], confidence: [], confidence_fps: PEDAL_FPS });
    tauriMocks.savePlayback.mockResolvedValue("/saves/a.json");
    const { result } = renderEngine();
    await act(async () => result.current.engine.loadTranslatedSheet("y y y", 140, "sheet-1"));
    expect(result.current.engine.sheetSongId).toBe("sheet-1");
    await act(async () => {
      await result.current.engine.save("n");
    });
    expect(tauriMocks.savePlayback.mock.calls[0][6]).toBe("sheet-1");
  });

  it("a sheet loaded without a library song has no sheet song id", async () => {
    tauriMocks.compileNotesFromSheet.mockResolvedValue({
      final_notes: [],
      played_notes: [],
      total_dur: 0.25,
      tempo_events: [],
      time_signatures: [],
      measure_boundaries: [],
    });
    tauriMocks.compilePedal.mockResolvedValue({ pedal_intervals: [], curve_on: [], curve_off: [], confidence: [], confidence_fps: PEDAL_FPS });
    const { result } = renderEngine();
    await act(async () => result.current.engine.loadTranslatedSheet("y y y", 140));
    expect(result.current.engine.sheetSongId).toBeNull();
  });

  it("a loaded sheet exposes its entered BPM as sheetBpm and leaves originalBpm at 0", async () => {
    tauriMocks.compileNotesFromSheet.mockResolvedValue({
      final_notes: [],
      played_notes: [],
      total_dur: 0.25,
      tempo_events: [],
      time_signatures: [],
      measure_boundaries: [],
    });
    tauriMocks.compilePedal.mockResolvedValue({ pedal_intervals: [], curve_on: [], curve_off: [], confidence: [], confidence_fps: PEDAL_FPS });
    const { result } = renderEngine();
    expect(result.current.engine.sheetBpm).toBe(0);
    await act(async () => result.current.engine.loadTranslatedSheet("y y y", 140));
    expect(result.current.engine.sheetBpm).toBe(140);
    expect(result.current.engine.originalBpm).toBe(0);
  });

  it("loading a MIDI file or clearing the song drops the sheet BPM", async () => {
    tauriMocks.compileNotesFromSheet.mockResolvedValue({
      final_notes: [],
      played_notes: [],
      total_dur: 0.25,
      tempo_events: [],
      time_signatures: [],
      measure_boundaries: [],
    });
    tauriMocks.compilePedal.mockResolvedValue({ pedal_intervals: [], curve_on: [], curve_off: [], confidence: [], confidence_fps: PEDAL_FPS });
    const { result } = renderEngine();
    await act(async () => result.current.engine.loadTranslatedSheet("y y y", 140));
    await act(async () => result.current.engine.loadFile("/real/song.mid", "song.mid"));
    expect(result.current.engine.sheetBpm).toBe(0);
    await act(async () => result.current.engine.loadTranslatedSheet("y y y", 90));
    await act(async () => result.current.engine.clearSong());
    expect(result.current.engine.sheetBpm).toBe(0);
  });

  it("setSheetSongId binds the loaded sheet to a library song, and loading a MIDI file unbinds it", async () => {
    const { result } = renderEngine();
    act(() => result.current.engine.setSheetSongId("sheet-2"));
    expect(result.current.engine.sheetSongId).toBe("sheet-2");
    await act(async () => result.current.engine.loadFile("/real/song.mid", "song.mid"));
    expect(result.current.engine.sheetSongId).toBeNull();
  });

  it("clearing the song unbinds the sheet song", async () => {
    const { result } = renderEngine();
    act(() => result.current.engine.setSheetSongId("sheet-3"));
    await act(async () => result.current.engine.clearSong());
    expect(result.current.engine.sheetSongId).toBeNull();
  });

  it("refreshLibrary bumps the count that the sidebar and the playback page refresh on", () => {
    const { result } = renderEngine();
    const before = result.current.engine.saveCount;
    act(() => result.current.engine.refreshLibrary());
    expect(result.current.engine.saveCount).toBe(before + 1);
  });

  it("save generates the pedal first when none is compiled and saves with the generated AI thresholds", async () => {
    const calls: string[] = [];
    tauriMocks.compilePedal.mockImplementation(async () => {
      calls.push("compilePedal");
      return { pedal_intervals: [[0, 1]], curve_on: [{ time: 0, value: 0.62 }], curve_off: [{ time: 0, value: 0.38 }], confidence: [], confidence_fps: PEDAL_FPS };
    });
    tauriMocks.savePlayback.mockImplementation(async () => {
      calls.push("savePlayback");
      return "/saves/x.json";
    });
    const { result } = renderEngine();
    await act(async () => result.current.engine.loadFile("/real/song.mid", "song.mid"));
    expect(result.current.engine.hasCompiledPedal).toBe(false);
    await act(async () => {
      await result.current.engine.save("named");
    });
    expect(calls).toEqual(["compilePedal", "savePlayback"]);
    expect(result.current.engine.hasCompiledPedal).toBe(true);
    const savedConfig = tauriMocks.savePlayback.mock.calls[0][0];
    expect(savedConfig.pedal_curve_on).toEqual([{ time: 0, value: 0.62 }]);
    expect(savedConfig.pedal_curve_off).toEqual([{ time: 0, value: 0.38 }]);
  });

  it("save does not regenerate a pedal that is already compiled", async () => {
    tauriMocks.compilePedal.mockResolvedValue({ pedal_intervals: [[0, 1]], curve_on: [], curve_off: [], confidence: [], confidence_fps: PEDAL_FPS });
    tauriMocks.savePlayback.mockResolvedValue("/saves/x.json");
    const { result } = renderEngine();
    await act(async () => result.current.engine.loadFile("/real/song.mid", "song.mid"));
    await act(async () => result.current.engine.generatePedal());
    tauriMocks.compilePedal.mockClear();
    await act(async () => {
      await result.current.engine.save("named");
    });
    expect(tauriMocks.compilePedal).not.toHaveBeenCalled();
    expect(tauriMocks.savePlayback).toHaveBeenCalledTimes(1);
  });

  it("isGeneratingPedal is true while save generates the pedal", async () => {
    let finish: (data: unknown) => void = () => {};
    tauriMocks.compilePedal.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    tauriMocks.savePlayback.mockResolvedValue("/saves/x.json");
    const { result } = renderEngine();
    await act(async () => result.current.engine.loadFile("/real/song.mid", "song.mid"));
    let pending: Promise<SaveResult> = Promise.resolve({ error: "unset" });
    act(() => {
      pending = result.current.engine.save("named");
    });
    expect(result.current.engine.isGeneratingPedal).toBe(true);
    await act(async () => {
      finish({ pedal_intervals: [], curve_on: [], curve_off: [], confidence: [], confidence_fps: PEDAL_FPS });
      await pending;
    });
    expect(result.current.engine.isGeneratingPedal).toBe(false);
  });

  it("save is refused while a pedal generation is already running", async () => {
    let finish: (data: unknown) => void = () => {};
    tauriMocks.compilePedal.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    const { result } = renderEngine();
    await act(async () => result.current.engine.loadFile("/real/song.mid", "song.mid"));
    let generating: Promise<void> = Promise.resolve();
    act(() => {
      generating = result.current.engine.generatePedal();
    });
    let saved: SaveResult | null = null;
    await act(async () => {
      saved = await result.current.engine.save("named");
    });
    expect(saved).toEqual({ error: "Pedal is still generating." });
    expect(tauriMocks.savePlayback).not.toHaveBeenCalled();
    await act(async () => {
      finish({ pedal_intervals: [], curve_on: [], curve_off: [], confidence: [], confidence_fps: PEDAL_FPS });
      await generating;
    });
  });

  it("save without a name uses just the file name as the default", async () => {
    tauriMocks.savePlayback.mockResolvedValue("/saves/out.json");
    const { result } = renderEngine();
    await act(async () => result.current.engine.loadFile("/real/song.mid", "song.mid"));
    await act(async () => {
      await result.current.engine.save();
    });
    expect(tauriMocks.savePlayback.mock.calls[0][4]).toBe("song");
  });

  it("saveCount goes up by one after each successful save and not after a failed one", async () => {
    tauriMocks.savePlayback.mockResolvedValueOnce("/saves/a.json").mockRejectedValueOnce(new Error("boom"));
    tauriMocks.savePlayback.mockResolvedValueOnce("/saves/b.json");
    const { result } = renderEngine();
    await act(async () => result.current.engine.loadFile("/real/song.mid", "song.mid"));
    expect(result.current.engine.saveCount).toBe(0);
    await act(async () => {
      await result.current.engine.save("a");
    });
    expect(result.current.engine.saveCount).toBe(1);
    await act(async () => {
      await result.current.engine.save("fails");
    });
    expect(result.current.engine.saveCount).toBe(1);
    await act(async () => {
      await result.current.engine.save("b");
    });
    expect(result.current.engine.saveCount).toBe(2);
  });

  it("isSaving is true while the backend call is pending and a second save is refused", async () => {
    let finish: (path: string) => void = () => {};
    tauriMocks.savePlayback.mockReturnValue(new Promise<string>((resolve) => (finish = resolve)));
    const { result } = renderEngine();
    await act(async () => result.current.engine.loadFile("/real/song.mid", "song.mid"));
    let first: Promise<SaveResult> = Promise.resolve({ error: "unset" });
    act(() => {
      first = result.current.engine.save("one");
    });
    expect(result.current.engine.isSaving).toBe(true);
    let second: SaveResult | null = null;
    await act(async () => {
      second = await result.current.engine.save("two");
    });
    expect(second).toEqual({ error: "A save is already in progress." });
    expect(tauriMocks.savePlayback).toHaveBeenCalledTimes(1);
    await act(async () => {
      finish("/saves/one.json");
      await first;
    });
    expect(result.current.engine.isSaving).toBe(false);
  });

  it("save logs a failure message and returns null when the backend call rejects", async () => {
    tauriMocks.savePlayback.mockRejectedValue(new Error("No save directory is configured."));
    const { result } = renderEngine();
    let failed: SaveResult | null = null;
    await act(async () => {
      failed = await result.current.engine.save("x");
    });
    expect(failed).toEqual({ error: "Error: No save directory is configured." });
    expect(result.current.log.entries.some((e) => e.level === "WARN" && e.line.includes("Failed to save"))).toBe(
      true,
    );
  });

  it("hotkey_save_requested uses the CURRENT fileName, not whichever one existed when the listener was registered (stale-closure regression guard)", async () => {
    tauriMocks.savePlayback.mockResolvedValue("/saves/out.json");
    const { result } = renderEngine();

    await waitFor(() => expect(eventHandlers.has("hotkey_save_requested")).toBe(true));

    await act(async () => result.current.engine.loadFile("/real/first.mid", "first.mid"));
    await act(async () => result.current.engine.loadFile("/real/second.mid", "second.mid"));
    expect(result.current.engine.fileName).toBe("second.mid");

    await act(async () => eventHandlers.get("hotkey_save_requested")!(null));

    expect(tauriMocks.savePlayback).toHaveBeenCalledTimes(1);
    expect(tauriMocks.savePlayback.mock.calls[0][3]).toBe("second.mid");
  });

  it("hotkey_toggle_requested calls play() when not playing, togglePause() when already playing", async () => {
    tauriMocks.compilePedal.mockResolvedValue({ pedal_intervals: [], curve_on: [], curve_off: [], confidence: [], confidence_fps: PEDAL_FPS });
    tauriMocks.startPlayback.mockResolvedValue(undefined);
    tauriMocks.togglePause.mockResolvedValue(undefined);
    renderEngine();

    await waitFor(() => expect(eventHandlers.has("hotkey_toggle_requested")).toBe(true));

    await act(async () => eventHandlers.get("hotkey_toggle_requested")!(null));
    expect(tauriMocks.startPlayback).toHaveBeenCalledTimes(1);
    expect(tauriMocks.togglePause).not.toHaveBeenCalled();

    await act(async () => {
      eventHandlers.get("playback_started")?.(null);
    });

    await act(async () => eventHandlers.get("hotkey_toggle_requested")!(null));
    expect(tauriMocks.togglePause).toHaveBeenCalledTimes(1);
  });

  it("the shortcut after the engine auto-paused at the end of the song seeks to the start before resuming", async () => {
    tauriMocks.togglePause.mockResolvedValue(undefined);
    tauriMocks.seekPlayback.mockResolvedValue(undefined);
    const { result } = renderEngine();
    await waitFor(() => expect(eventHandlers.has("hotkey_toggle_requested")).toBe(true));
    await act(async () => {
      eventHandlers.get("playback_started")?.(null);
    });
    await act(async () => {
      eventHandlers.get("auto_paused")?.(null);
    });
    await act(async () => eventHandlers.get("hotkey_toggle_requested")!(null));
    expect(tauriMocks.seekPlayback).toHaveBeenCalledWith(0);
    expect(tauriMocks.togglePause).toHaveBeenCalledTimes(1);
    expect(result.current.engine.isPaused).toBe(false);
  });

  it("resumeSave calls resume_from_save and populates notes/duration, marking both notes and pedal as compiled", async () => {
    const resumedNote = {
      id: 0,
      pitch: 60,
      velocity: 80,
      start_time: 0,
      duration: 1,
      hand: "unknown",
      original_track_index: -1,
      channel: -1,
    };
    tauriMocks.resumeFromSave.mockResolvedValue({
      ...NO_SAVED_CURVES,
      pedal_intervals: [],
      final_notes: [resumedNote],
      played_notes: [resumedNote],
      total_dur: 5.5,
      tempo_events: [[0, 500_000]],
      time_signatures: [],
      measure_boundaries: [[0, 2], [2, 4]],
    });
    const { result } = renderEngine();
    let resumed: boolean | void = false;
    await act(async () => {
      resumed = await result.current.engine.resumeSave("/saves/song.json", "song");
    });
    expect(resumed).toBe(true);
    expect(tauriMocks.resumeFromSave).toHaveBeenCalledWith("/saves/song.json");
    expect(result.current.engine.finalNotes).toHaveLength(1);
    expect(result.current.engine.playedNotes).toEqual([resumedNote]);
    expect(result.current.engine.totalDuration).toBe(5.5);
    expect(result.current.engine.hasCompiledNotes).toBe(true);
    expect(result.current.engine.hasCompiledPedal).toBe(true);
    expect(result.current.engine.fileName).toBe("song");
    expect(result.current.engine.measureBoundaries).toEqual([[0, 2], [2, 4]]);
  });

  it("resumeSave leaves hasCompiledPedal false so a stale prior pedal state can't be replayed after a failed resume", async () => {
    tauriMocks.resumeFromSave.mockRejectedValue(new Error("Save file has no compiled events."));
    const { result } = renderEngine();
    let resumed: boolean | void = true;
    await act(async () => {
      resumed = await result.current.engine.resumeSave("/saves/bad.json", "bad");
    });
    expect(resumed).toBe(false);
    expect(result.current.engine.hasCompiledPedal).toBe(false);
    expect(result.current.log.entries.some((e) => e.level === "WARN" && e.line.includes("Failed to resume"))).toBe(
      true,
    );
  });

  it("resumeSave, once played, does NOT trigger a redundant compile_pedal call from play()", async () => {
    tauriMocks.resumeFromSave.mockResolvedValue({ final_notes: [], played_notes: [], total_dur: 1, pedal_intervals: [], ...NO_SAVED_CURVES });
    tauriMocks.startPlayback.mockResolvedValue(undefined);
    const { result } = renderEngine();
    await act(async () => result.current.engine.resumeSave("/saves/song.json", "song"));
    await act(async () => result.current.engine.play());
    expect(tauriMocks.compilePedal).not.toHaveBeenCalled();
    expect(tauriMocks.startPlayback).toHaveBeenCalledTimes(1);
  });

  it("loadTranslatedSheet compiles from the sheet and the pedal and does not start playback", async () => {
    tauriMocks.compileNotesFromSheet.mockResolvedValue({
      final_notes: [
        { id: 0, pitch: 60, velocity: 64, start_time: 0, duration: 0.25, hand: "right", original_track_index: 0, channel: 0 },
      ],
      played_notes: [
        { id: 0, pitch: 60, velocity: 64, start_time: 0, duration: 0.25, hand: "right", original_track_index: 0, channel: 0 },
      ],
      total_dur: 0.25,
      tempo_events: [[0, 428_571]],
      time_signatures: [],
      measure_boundaries: [[0, 0.25]],
    });
    tauriMocks.compilePedal.mockResolvedValue({ pedal_intervals: [], curve_on: [], curve_off: [], confidence: [], confidence_fps: PEDAL_FPS });
    tauriMocks.startPlayback.mockResolvedValue(undefined);
    tauriMocks.seekPlayback.mockResolvedValue(undefined);
    const { result } = renderEngine();
    await act(async () => result.current.engine.clock.setDuration(60));
    await act(async () => result.current.engine.seek(17.5));

    await act(async () => result.current.engine.loadTranslatedSheet("y y y", 140));

    expect(tauriMocks.compileNotesFromSheet).toHaveBeenCalledTimes(1);
    const [config, sheetText, bpm] = tauriMocks.compileNotesFromSheet.mock.calls[0];
    expect(sheetText).toBe("y y y");
    expect(bpm).toBe(140);
    expect(config.tempo).toBe(100);
    expect(result.current.engine.finalNotes).toHaveLength(1);
    expect(result.current.engine.playedNotes).toHaveLength(1);
    expect(result.current.engine.totalDuration).toBe(0.25);
    expect(result.current.engine.hasCompiledNotes).toBe(true);
    expect(tauriMocks.compilePedal).toHaveBeenCalledTimes(1);
    expect(tauriMocks.startPlayback).not.toHaveBeenCalled();
    expect(result.current.engine.clock.time()).toBe(0);
    expect(result.current.engine.tempoEvents).toEqual([[0, 428_571]]);
  });

  it("the transport Play starts the loaded sheet from the start", async () => {
    tauriMocks.compileNotesFromSheet.mockResolvedValue({
      final_notes: [],
      played_notes: [],
      total_dur: 1,
      tempo_events: [],
      time_signatures: [],
      measure_boundaries: [],
    });
    tauriMocks.compilePedal.mockResolvedValue({ pedal_intervals: [], curve_on: [], curve_off: [], confidence: [], confidence_fps: PEDAL_FPS });
    tauriMocks.startPlayback.mockResolvedValue(undefined);
    const { result } = renderEngine();
    await act(async () => result.current.engine.loadTranslatedSheet("y y y", 140));
    expect(result.current.engine.hasCompiledNotes).toBe(true);
    await act(async () => result.current.engine.play());
    expect(tauriMocks.startPlayback).toHaveBeenCalledTimes(1);
    expect(tauriMocks.startPlayback.mock.calls[0][1]).toBe("");
    expect(tauriMocks.startPlayback.mock.calls[0][2]).toBe(0);
  });

  it("loadTranslatedSheet stops a song that is playing before it loads the sheet", async () => {
    tauriMocks.stopPlayback.mockResolvedValue(undefined);
    tauriMocks.compileNotesFromSheet.mockRejectedValue(new Error("no notes"));
    const { result } = renderEngine();
    await waitFor(() => expect(eventHandlers.has("playback_started")).toBe(true));
    await act(async () => {
      eventHandlers.get("playback_started")?.(null);
    });
    await act(async () => result.current.engine.loadTranslatedSheet("y y y", 140));
    expect(tauriMocks.stopPlayback).toHaveBeenCalledTimes(1);
    expect(tauriMocks.stopPlayback.mock.invocationCallOrder[0]).toBeLessThan(
      tauriMocks.compileNotesFromSheet.mock.invocationCallOrder[0],
    );
  });

  it("loadTranslatedSheet does not call stop when nothing is playing", async () => {
    tauriMocks.compileNotesFromSheet.mockRejectedValue(new Error("no notes"));
    const { result } = renderEngine();
    await act(async () => result.current.engine.loadTranslatedSheet("y y y", 140));
    expect(tauriMocks.stopPlayback).not.toHaveBeenCalled();
  });

  it("loadTranslatedSheet logs a failure and never compiles the pedal when compile_notes_from_sheet rejects", async () => {
    tauriMocks.compileNotesFromSheet.mockRejectedValue(new Error("Sheet produced zero playable notes."));
    const { result } = renderEngine();
    await act(async () => result.current.engine.loadTranslatedSheet("~~~", 120));
    expect(tauriMocks.compilePedal).not.toHaveBeenCalled();
    expect(tauriMocks.startPlayback).not.toHaveBeenCalled();
    expect(
      result.current.log.entries.some((e) => e.level === "WARN" && e.line.includes("Failed to load translated sheet")),
    ).toBe(true);
  });

  describe("Debug tab Session Snapshot wiring", () => {
    it("loadFile clears the snapshot then sets file/source, and tempo once the parse resolves", async () => {
      tauriMocks.parseMidiStructure.mockResolvedValue({
        tracks: [{ index: 0, name: "Melody", note_count: 50, instrument_name: "Piano", is_drum: false }],
        initial_bpm: 128.6,
      });
      const { result } = renderEngine();
      await act(async () => result.current.engine.loadFile("/real/song.mid", "song.mid"));
      expect(result.current.log.snapshot.file).toBe("song.mid");
      expect(result.current.log.snapshot.source).toBe("MIDI file");
      expect(result.current.log.snapshot.tempo).toBe("129 BPM");
    });

    it("confirmTrackSelection sets tracks/notes/duration on the snapshot", async () => {
      tauriMocks.parseMidiStructure.mockResolvedValue({
        tracks: [{ index: 0, name: "Melody", note_count: 50, instrument_name: "Piano", is_drum: false }],
        initial_bpm: 120,
      });
      tauriMocks.compileNotes.mockResolvedValue({
        final_notes: [
          { id: 0, pitch: 60, velocity: 80, start_time: 0, duration: 1, hand: "left", original_track_index: 0, channel: 0 },
        ],
        played_notes: [],
        total_dur: 125,
        tempo_events: [],
        time_signatures: [],
        measure_boundaries: [],
      });
      const { result } = renderEngine();
      await act(async () => result.current.engine.loadFile("/real/song.mid", "song.mid"));
      await act(async () => result.current.engine.confirmTrackSelection([{ index: 0, role: "Auto-Detect" }]));
      expect(result.current.log.snapshot.tracks).toBe("1");
      expect(result.current.log.snapshot.notes).toBe("1");
      expect(result.current.log.snapshot.duration).toBe("2:05");
    });

    it("generatePedal sets the pedal press count on the snapshot", async () => {
      tauriMocks.compilePedal.mockResolvedValue({ pedal_intervals: [[0, 1], [2, 3], [4, 5]], curve_on: [], curve_off: [], confidence: [], confidence_fps: PEDAL_FPS });
      const { result } = renderEngine();
      await act(async () => result.current.engine.generatePedal());
      expect(result.current.log.snapshot.pedal).toBe("3 presses");
    });

    it("resumeSave clears the snapshot then sets file/source/tracks/pedal from the resumed save", async () => {
      tauriMocks.resumeFromSave.mockResolvedValue({
      ...NO_SAVED_CURVES,
      pedal_intervals: [],
        final_notes: [],
        played_notes: [],
        total_dur: 5.5,
        tempo_events: [],
        time_signatures: [],
        measure_boundaries: [],
        track_count: 4,
        pedal_count: 9,
      });
      const { result } = renderEngine();
      await act(async () => result.current.engine.resumeSave("/saves/song.json", "song"));
      expect(result.current.log.snapshot.file).toBe("song");
      expect(result.current.log.snapshot.source).toBe("Save file");
      expect(result.current.log.snapshot.tracks).toBe("4");
      expect(result.current.log.snapshot.pedal).toBe("9 presses");
    });

    it("loadTranslatedSheet clears the snapshot then sets file/source/tempo for the pasted sheet", async () => {
      tauriMocks.compileNotesFromSheet.mockResolvedValue({
        final_notes: [],
        played_notes: [],
        total_dur: 1,
        tempo_events: [],
        time_signatures: [],
        measure_boundaries: [],
      });
      tauriMocks.compilePedal.mockResolvedValue({ pedal_intervals: [], curve_on: [], curve_off: [], confidence: [], confidence_fps: PEDAL_FPS });
      tauriMocks.startPlayback.mockResolvedValue(undefined);
      const { result } = renderEngine();
      await act(async () => result.current.engine.loadTranslatedSheet("y y y", 140));
      expect(result.current.log.snapshot.file).toBe("(pasted sheet)");
      expect(result.current.log.snapshot.source).toBe("Virtual Piano import");
      expect(result.current.log.snapshot.tempo).toBe("140 BPM");
    });
  });
});

describe("PlaybackEngineContext config changes (Tauri mode)", () => {
  const TIMELINE = {
    final_notes: [{ id: 0, pitch: 60, velocity: 80, start_time: 0, duration: 1, hand: "left", original_track_index: 0, channel: 0 }],
    played_notes: [],
    total_dur: 4,
    tempo_events: [],
    time_signatures: [],
    measure_boundaries: [],
  };
  const PEDAL = { pedal_intervals: [[0, 1]], curve_on: [{ time: 0, value: 0.6 }], curve_off: [{ time: 0, value: 0.3 }], confidence: [], confidence_fps: PEDAL_FPS };

  async function loadCompiledSong() {
    tauriMocks.isTauri.mockReturnValue(true);
    tauriMocks.parseMidiStructure.mockResolvedValue({
      tracks: [{ index: 0, name: "Melody", note_count: 50, instrument_name: "Piano", is_drum: false }],
      initial_bpm: 120,
    });
    tauriMocks.compileNotes.mockReset().mockResolvedValue(TIMELINE);
    tauriMocks.compilePedal.mockReset().mockResolvedValue(PEDAL);
    const view = renderEngine();
    await act(async () => view.result.current.engine.loadFile("/real/song.mid", "song.mid"));
    await act(async () => view.result.current.engine.confirmTrackSelection([{ index: 0, role: "Auto-Detect" }]));
    await act(async () => view.result.current.engine.generatePedal());
    return view;
  }

  it("is not dirty right after compiling, even though compiling writes the AI thresholds into the config", async () => {
    const { result } = await loadCompiledSong();
    expect(result.current.playbackConfig.config.pedal_curve_on).toEqual([{ time: 0, value: 0.6 }]);
    expect(result.current.engine.configDirty).toBe(false);
  });

  it("is not dirty before anything is compiled or after changes to settings that do not affect the compiled playback", async () => {
    tauriMocks.isTauri.mockReturnValue(true);
    const { result } = renderEngine();
    act(() => result.current.playbackConfig.updateConfig({ tempo: 140 }));
    expect(result.current.engine.configDirty).toBe(false);
    const loaded = await loadCompiledSong();
    act(() => loaded.result.current.playbackConfig.updateConfig({ countdown: false, transpose: 2, debug_mode: true }));
    expect(loaded.result.current.engine.configDirty).toBe(false);
  });

  it("becomes dirty when a compiled setting really changes and clean again when it is changed back", async () => {
    const { result } = await loadCompiledSong();
    act(() => result.current.playbackConfig.updateConfig({ vary_timing: true }));
    expect(result.current.engine.configDirty).toBe(true);
    act(() => result.current.playbackConfig.updateConfig({ vary_timing: false }));
    expect(result.current.engine.configDirty).toBe(false);
  });

  it("applying a notes change recompiles the notes and then the pedal with the new settings", async () => {
    const { result } = await loadCompiledSong();
    act(() => result.current.playbackConfig.updateConfig({ tempo: 150 }));
    expect(result.current.engine.configDirty).toBe(true);
    await act(async () => result.current.engine.applyConfigChanges());
    expect(tauriMocks.compileNotes).toHaveBeenCalledTimes(2);
    expect(tauriMocks.compileNotes.mock.calls[1][0].tempo).toBe(150);
    expect(tauriMocks.compilePedal).toHaveBeenCalledTimes(2);
    expect(result.current.engine.configDirty).toBe(false);
  });

  it("applying a pedal-only change recompiles just the pedal", async () => {
    const { result } = await loadCompiledSong();
    act(() => result.current.playbackConfig.updateConfig({ pedal_curve_on: [{ time: 0, value: 0.7 }] }));
    expect(result.current.engine.configDirty).toBe(true);
    await act(async () => result.current.engine.applyConfigChanges());
    expect(tauriMocks.compileNotes).toHaveBeenCalledTimes(1);
    expect(tauriMocks.compilePedal).toHaveBeenCalledTimes(2);
  });

  it("stops a running playback before recompiling", async () => {
    const { result } = await loadCompiledSong();
    tauriMocks.startPlayback.mockResolvedValue(undefined);
    tauriMocks.stopPlayback.mockResolvedValue(undefined);
    await act(async () => result.current.engine.play());
    act(() => eventHandlers.get("playback_started")?.(null));
    act(() => result.current.playbackConfig.updateConfig({ vary_timing: true }));
    await act(async () => result.current.engine.applyConfigChanges());
    expect(tauriMocks.compileNotes).toHaveBeenCalledTimes(2);
  });

  it("discarding puts the compiled settings back and hides the prompt", async () => {
    const { result } = await loadCompiledSong();
    act(() => result.current.playbackConfig.updateConfig({ vary_timing: true, pedal_curve_off: [{ time: 0, value: 0.1 }] }));
    expect(result.current.engine.configDirty).toBe(true);
    act(() => result.current.engine.discardConfigChanges());
    expect(result.current.playbackConfig.config.vary_timing).toBe(false);
    expect(result.current.playbackConfig.config.pedal_curve_off).toEqual([{ time: 0, value: 0.3 }]);
    expect(result.current.engine.configDirty).toBe(false);
  });

  it("applying a notes change asks for the pedal with automatic curves, not the old song-timed ones", async () => {
    const { result } = await loadCompiledSong();
    expect(result.current.playbackConfig.config.pedal_curve_on).toHaveLength(1);
    act(() => result.current.playbackConfig.updateConfig({ tempo: 150 }));
    await act(async () => result.current.engine.applyConfigChanges());
    const pedalConfig = tauriMocks.compilePedal.mock.calls[1][0];
    expect(pedalConfig.pedal_curve_on).toEqual([]);
    expect(pedalConfig.pedal_curve_off).toEqual([]);
  });

  it("applying an edited curve sends the edited nodes to the backend and is clean afterwards", async () => {
    const { result } = await loadCompiledSong();
    const edited = [{ time: 0, value: 0.7 }, { time: 5, value: 0.5 }];
    act(() => result.current.playbackConfig.updateConfig({ pedal_curve_on: edited }));
    await act(async () => result.current.engine.applyConfigChanges());
    expect(tauriMocks.compilePedal.mock.calls[1][0].pedal_curve_on).toEqual(edited);
    expect(result.current.engine.configDirty).toBe(false);
  });

  it("reports the first generation's curves as the default to reset to", async () => {
    const { result } = await loadCompiledSong();
    expect(result.current.engine.defaultAiCurves).toEqual(flatCurves(0.6, 0.3));
    expect(result.current.engine.aiCurves).toEqual(flatCurves(0.6, 0.3));
  });

  it("compiling the notes again clears the curves and the default, since both belong to the old timing", async () => {
    const { result } = await loadCompiledSong();
    await act(async () => result.current.engine.confirmTrackSelection([{ index: 0, role: "Auto-Detect" }]));
    expect(result.current.playbackConfig.config.pedal_curve_on).toEqual([]);
    expect(result.current.playbackConfig.config.pedal_curve_off).toEqual([]);
    expect(result.current.engine.defaultAiCurves).toBeNull();
    expect(result.current.engine.hasCompiledPedal).toBe(false);
  });

  it("loading another file clears the previous song's curves from the config", async () => {
    const { result } = await loadCompiledSong();
    await act(async () => result.current.engine.loadFile("/real/next.mid", "next.mid"));
    expect(result.current.playbackConfig.config.pedal_curve_on).toEqual([]);
    expect(result.current.playbackConfig.config.pedal_curve_off).toEqual([]);
  });

  it("clearing the song clears the curves from the config", async () => {
    const { result } = await loadCompiledSong();
    await act(async () => result.current.engine.clearSong());
    expect(result.current.playbackConfig.config.pedal_curve_on).toEqual([]);
    expect(result.current.engine.aiCurves).toBeNull();
  });

  it("clearing the song clears the dirty state", async () => {
    const { result } = await loadCompiledSong();
    act(() => result.current.playbackConfig.updateConfig({ vary_timing: true }));
    await act(async () => result.current.engine.clearSong());
    expect(result.current.engine.configDirty).toBe(false);
  });
});

describe("PlaybackEngineContext saved threshold curves (Tauri mode)", () => {
  const SAVE = {
    final_notes: [],
    played_notes: [],
    total_dur: 1,
    tempo_events: [],
    time_signatures: [],
    measure_boundaries: [],
    track_count: 1,
    pedal_count: 1,
    pedal_intervals: [],
  };

  beforeEach(() => {
    tauriMocks.isTauri.mockReturnValue(true);
  });

  it("a resumed save shows the pedal intervals of its saved events", async () => {
    tauriMocks.resumeFromSave.mockResolvedValue({
      ...SAVE,
      ...NO_SAVED_CURVES,
      pedal_intervals: [[0, 1], [2, 3]],
    });
    const { result } = renderEngine();
    await act(async () => result.current.engine.resumeSave("/saves/song.json", "song"));
    expect(result.current.engine.pedalIntervals).toEqual([[0, 1], [2, 3]]);
  });

  it("an older save with the single thresholds loads them as flat lines and raises the notice", async () => {
    tauriMocks.resumeFromSave.mockResolvedValue({
      ...SAVE,
      pedal_curve_on: [{ time: 0, value: 0.57 }],
      pedal_curve_off: [{ time: 0, value: 0.54 }],
      legacy_pedal_thresholds: true,
    });
    const { result } = renderEngine();
    expect(result.current.engine.legacyThresholdNotice).toBe(false);
    await act(async () => result.current.engine.resumeSave("/saves/old.json", "old"));
    expect(result.current.playbackConfig.config.pedal_curve_on).toEqual([{ time: 0, value: 0.57 }]);
    expect(result.current.playbackConfig.config.pedal_curve_off).toEqual([{ time: 0, value: 0.54 }]);
    expect(result.current.engine.legacyThresholdNotice).toBe(true);
  });

  it("dismissing the notice clears it", async () => {
    tauriMocks.resumeFromSave.mockResolvedValue({
      ...SAVE,
      pedal_curve_on: [{ time: 0, value: 0.57 }],
      pedal_curve_off: [{ time: 0, value: 0.54 }],
      legacy_pedal_thresholds: true,
    });
    const { result } = renderEngine();
    await act(async () => result.current.engine.resumeSave("/saves/old.json", "old"));
    act(() => result.current.engine.dismissLegacyThresholdNotice());
    expect(result.current.engine.legacyThresholdNotice).toBe(false);
  });

  it("a save made with curves loads them without a notice", async () => {
    const on = [{ time: 0, value: 0.6 }, { time: 5, value: 0.4 }];
    const off = [{ time: 0, value: 0.5 }, { time: 5, value: 0.3 }];
    tauriMocks.resumeFromSave.mockResolvedValue({
      ...SAVE,
      pedal_curve_on: on,
      pedal_curve_off: off,
      legacy_pedal_thresholds: false,
    });
    const { result } = renderEngine();
    await act(async () => result.current.engine.resumeSave("/saves/new.json", "new"));
    expect(result.current.playbackConfig.config.pedal_curve_on).toEqual(on);
    expect(result.current.playbackConfig.config.pedal_curve_off).toEqual(off);
    expect(result.current.engine.legacyThresholdNotice).toBe(false);
  });

  it("a save without pedal settings clears the curves and raises no notice", async () => {
    tauriMocks.resumeFromSave.mockResolvedValue({ ...SAVE, ...NO_SAVED_CURVES });
    const { result } = renderEngine();
    await act(async () => result.current.engine.resumeSave("/saves/plain.json", "plain"));
    expect(result.current.playbackConfig.config.pedal_curve_on).toEqual([]);
    expect(result.current.engine.legacyThresholdNotice).toBe(false);
  });
});

describe("PlaybackEngineContext Load and Edit (Tauri mode)", () => {
  const SAVE_PATH = "/saves/song.json";
  const EDIT_MIDI = "/music/song.mid";
  const CURVE_ON = [{ time: 0, value: 0.6 }, { time: 5, value: 0.4 }];
  const CURVE_OFF = [{ time: 0, value: 0.5 }, { time: 5, value: 0.3 }];
  const SAVED_TEMPO = 80;
  const SAVED_TRANSPOSE = 2;
  const SAVED_ARTICULATION = 90;
  const SAVED_DRIFT = 30;
  const BPM = 132;

  const parsed = {
    tracks: [
      { index: 0, name: "Click", note_count: 3, instrument_name: "Drums/Percussion", is_drum: true },
      { index: 1, name: "Piano", note_count: 12, instrument_name: "Piano", is_drum: false },
      { index: 2, name: "Bass", note_count: 7, instrument_name: "Piano", is_drum: false },
    ],
    initial_bpm: BPM,
  };
  const timeline = {
    final_notes: [],
    played_notes: [],
    total_dur: 10,
    tempo_events: [[0, 500_000]],
    time_signatures: [],
    measure_boundaries: [[0, 2]],
  };
  const pedal = { pedal_intervals: [[0, 1]], curve_on: CURVE_ON, curve_off: CURVE_OFF, confidence: [], confidence_fps: PEDAL_FPS };

  function plan(patch: Partial<SaveEditPlan> = {}): SaveEditPlan {
    const saved = {
      ...DEFAULT_CONFIG,
      tempo: SAVED_TEMPO,
      transpose: SAVED_TRANSPOSE,
      articulation: SAVED_ARTICULATION,
      drift_decay_factor: SAVED_DRIFT,
      pedal_style: "ai",
      pedal_curve_on: CURVE_ON,
      pedal_curve_off: CURVE_OFF,
    };
    return {
      midi_file: EDIT_MIDI,
      settings: toBackendConfig(saved, EDIT_MIDI),
      tracks: [
        { index: 1, role: "Right Hand", name: "Piano", note_count: 12 },
        { index: 2, role: "Left Hand", name: "Bass", note_count: 7 },
      ],
      legacy_pedal_thresholds: false,
      ...patch,
    };
  }

  beforeEach(() => {
    tauriMocks.isTauri.mockReturnValue(true);
    tauriMocks.loadSaveForEdit.mockReset().mockResolvedValue(plan());
    tauriMocks.parseMidiStructure.mockResolvedValue(parsed);
    tauriMocks.compileNotes.mockResolvedValue(timeline);
    tauriMocks.compilePedal.mockResolvedValue(pedal);
    tauriMocks.savePlayback.mockResolvedValue("/saves/new.json");
    tauriMocks.stopPlayback.mockResolvedValue(undefined);
  });

  async function loadAndEdit(result: ReturnType<typeof renderEngine>["result"]) {
    await act(async () => result.current.engine.loadSaveForEditing(SAVE_PATH, "song"));
  }

  it("opens the MIDI file the save names and shows it as the loaded song", async () => {
    const { result } = renderEngine();
    await loadAndEdit(result);
    expect(tauriMocks.loadSaveForEdit).toHaveBeenCalledWith(SAVE_PATH);
    expect(tauriMocks.parseMidiStructure).toHaveBeenCalledWith(EDIT_MIDI);
    expect(result.current.engine.fileName).toBe("song.mid");
    expect(result.current.engine.midiFilePath).toBe(EDIT_MIDI);
    expect(result.current.engine.tracks).toEqual(parsed.tracks);
    expect(result.current.engine.originalBpm).toBe(BPM);
  });

  it("puts every saved setting into the Playback settings in the units the controls use", async () => {
    const { result } = renderEngine();
    await loadAndEdit(result);
    const config = result.current.playbackConfig.config;
    expect(config.tempo).toBe(SAVED_TEMPO);
    expect(config.transpose).toBe(SAVED_TRANSPOSE);
    expect(config.articulation).toBe(SAVED_ARTICULATION);
    expect(config.drift_decay_factor).toBe(SAVED_DRIFT);
    expect(config.pedal_style).toBe("ai");
  });

  it("compiles the notes with the saved settings and the saved track selection", async () => {
    const { result } = renderEngine();
    await loadAndEdit(result);
    expect(tauriMocks.compileNotes).toHaveBeenCalledTimes(1);
    const [config, midiFile, selectedTracksInfo] = tauriMocks.compileNotes.mock.calls[0];
    expect(config.tempo).toBe(SAVED_TEMPO);
    expect(config.transpose).toBe(SAVED_TRANSPOSE);
    expect(config.articulation).toBe(SAVED_ARTICULATION);
    expect(midiFile).toBe(EDIT_MIDI);
    expect(selectedTracksInfo).toEqual([
      [1, "Right Hand"],
      [2, "Left Hand"],
    ]);
  });

  it("then compiles the pedal with the saved settings and the saved pedal curves", async () => {
    const { result } = renderEngine();
    await loadAndEdit(result);
    expect(tauriMocks.compilePedal).toHaveBeenCalledTimes(1);
    const [config, midiFile] = tauriMocks.compilePedal.mock.calls[0];
    expect(config.pedal_style).toBe("ai");
    expect(config.pedal_curve_on).toEqual(CURVE_ON);
    expect(config.pedal_curve_off).toEqual(CURVE_OFF);
    expect(midiFile).toBe(EDIT_MIDI);
    expect(tauriMocks.compileNotes.mock.invocationCallOrder[0]).toBeLessThan(
      tauriMocks.compilePedal.mock.invocationCallOrder[0],
    );
  });

  it("leaves the song compiled and editable, with the saved curves shown and nothing waiting to be applied", async () => {
    const { result } = renderEngine();
    await loadAndEdit(result);
    const engine = result.current.engine;
    expect(engine.hasCompiledNotes).toBe(true);
    expect(engine.hasCompiledPedal).toBe(true);
    expect(engine.totalDuration).toBe(timeline.total_dur);
    expect(engine.pedalIntervals).toEqual(pedal.pedal_intervals);
    expect(result.current.playbackConfig.config.pedal_curve_on).toEqual(CURVE_ON);
    expect(result.current.playbackConfig.config.pedal_curve_off).toEqual(CURVE_OFF);
    expect(engine.configDirty).toBe(false);
    expect(engine.legacyThresholdNotice).toBe(false);
  });

  it("lists the saved tracks as the loaded parts with their hands", async () => {
    const { result } = renderEngine();
    await loadAndEdit(result);
    const parts = result.current.engine.parts;
    expect(parts.map((p) => p.name)).toEqual(["Piano", "Bass"]);
    expect(parts[0].meta).toContain("12");
    expect(parts[0].meta).toContain("Right");
    expect(parts[1].meta).toContain("7");
    expect(parts[1].meta).toContain("Left");
  });

  it("names an automatic hand as Auto", async () => {
    tauriMocks.loadSaveForEdit.mockResolvedValue(
      plan({ tracks: [{ index: 1, role: "Auto-Detect", name: "Piano", note_count: 12 }] }),
    );
    const { result } = renderEngine();
    await loadAndEdit(result);
    expect(result.current.engine.parts[0].meta).toContain("Auto");
  });

  it("a later save of the edited song records the saved tracks and the MIDI path", async () => {
    const { result } = renderEngine();
    await loadAndEdit(result);
    await act(async () => {
      await result.current.engine.save("edited");
    });
    const [config, midiFile, selectedTracksInfo, fileName, saveName] = tauriMocks.savePlayback.mock.calls[0];
    expect(config.tempo).toBe(SAVED_TEMPO);
    expect(midiFile).toBe(EDIT_MIDI);
    expect(selectedTracksInfo).toEqual([
      [1, "Right Hand"],
      [2, "Left Hand"],
    ]);
    expect(fileName).toBe("song.mid");
    expect(saveName).toBe("edited");
  });

  it("an older save with the single thresholds raises the older save notice", async () => {
    tauriMocks.loadSaveForEdit.mockResolvedValue(plan({ legacy_pedal_thresholds: true }));
    const { result } = renderEngine();
    await loadAndEdit(result);
    expect(result.current.engine.legacyThresholdNotice).toBe(true);
  });

  it("reports why the save cannot be opened and compiles nothing", async () => {
    const reason = "The MIDI file for this save was not found: /music/song.mid. Move it back, or use Load.";
    tauriMocks.loadSaveForEdit.mockRejectedValue(reason);
    const { result } = renderEngine();
    expect(result.current.engine.loadError).toBeNull();
    await loadAndEdit(result);
    expect(result.current.engine.loadError).toBe(reason);
    expect(tauriMocks.parseMidiStructure).not.toHaveBeenCalled();
    expect(tauriMocks.compileNotes).not.toHaveBeenCalled();
    expect(tauriMocks.compilePedal).not.toHaveBeenCalled();
    expect(result.current.log.entries.some((e) => e.level === "WARN" && e.line.includes(reason))).toBe(true);
  });

  it("leaves the song that was loaded before untouched when the save cannot be opened", async () => {
    const { result } = renderEngine();
    await act(async () => result.current.engine.loadFile("/real/other.mid", "other.mid"));
    tauriMocks.loadSaveForEdit.mockRejectedValue("nope");
    await loadAndEdit(result);
    expect(result.current.engine.fileName).toBe("other.mid");
  });

  it("dismissing the load error clears it", async () => {
    tauriMocks.loadSaveForEdit.mockRejectedValue("nope");
    const { result } = renderEngine();
    await loadAndEdit(result);
    act(() => result.current.engine.dismissLoadError());
    expect(result.current.engine.loadError).toBeNull();
  });

  it("a new attempt clears the error of the previous one", async () => {
    tauriMocks.loadSaveForEdit.mockRejectedValueOnce("nope");
    const { result } = renderEngine();
    await loadAndEdit(result);
    expect(result.current.engine.loadError).toBe("nope");
    await loadAndEdit(result);
    expect(result.current.engine.loadError).toBeNull();
  });

  it("reports a MIDI file that cannot be parsed and compiles nothing", async () => {
    tauriMocks.parseMidiStructure.mockRejectedValue("bad file");
    const { result } = renderEngine();
    await loadAndEdit(result);
    expect(result.current.engine.loadError).toContain("bad file");
    expect(tauriMocks.compileNotes).not.toHaveBeenCalled();
    expect(result.current.engine.tracks).toHaveLength(0);
  });

  it("does not generate the pedal when the notes fail to compile", async () => {
    tauriMocks.compileNotes.mockRejectedValue(new Error("boom"));
    const { result } = renderEngine();
    await loadAndEdit(result);
    expect(tauriMocks.compilePedal).not.toHaveBeenCalled();
    expect(result.current.engine.hasCompiledNotes).toBe(false);
    expect(result.current.log.entries.some((e) => e.level === "WARN" && e.line.includes("Failed to compile notes"))).toBe(
      true,
    );
  });

  it("shows the blocked input notice when the notes contain input that is not a key press", async () => {
    tauriMocks.compileNotes.mockRejectedValue(`${BLOCKED_INPUT_PREFIX}event #1 is not a key`);
    const { result } = renderEngine();
    await loadAndEdit(result);
    expect(result.current.engine.blockedInput).toContain("event #1 is not a key");
  });

  it("stops a song that is playing before it loads the save", async () => {
    const { result } = renderEngine();
    await waitFor(() => expect(eventHandlers.has("playback_started")).toBe(true));
    await act(async () => {
      eventHandlers.get("playback_started")?.(null);
    });
    await loadAndEdit(result);
    expect(tauriMocks.stopPlayback).toHaveBeenCalledTimes(1);
    expect(tauriMocks.stopPlayback.mock.invocationCallOrder[0]).toBeLessThan(
      tauriMocks.loadSaveForEdit.mock.invocationCallOrder[0],
    );
  });

  it("does not stop anything when nothing is playing", async () => {
    const { result } = renderEngine();
    await loadAndEdit(result);
    expect(tauriMocks.stopPlayback).not.toHaveBeenCalled();
  });

  it("drops the load when the song is cleared while the MIDI is still being read", async () => {
    const parse = deferred<typeof parsed>();
    tauriMocks.parseMidiStructure.mockReturnValue(parse.promise);
    const { result } = renderEngine();
    let running!: Promise<void>;
    act(() => {
      running = result.current.engine.loadSaveForEditing(SAVE_PATH, "song");
    });
    await waitFor(() => expect(tauriMocks.parseMidiStructure).toHaveBeenCalled());
    await act(async () => result.current.engine.clearSong());
    await act(async () => {
      parse.resolve(parsed);
      await running;
    });
    expect(tauriMocks.compileNotes).not.toHaveBeenCalled();
    expect(result.current.engine.fileName).toBe("");
    expect(result.current.engine.tracks).toHaveLength(0);
  });

  it("ignores a MIDI read failure that arrives after the song was cleared", async () => {
    const parse = deferred<typeof parsed>();
    tauriMocks.parseMidiStructure.mockReturnValue(parse.promise);
    const { result } = renderEngine();
    let running!: Promise<void>;
    act(() => {
      running = result.current.engine.loadSaveForEditing(SAVE_PATH, "song");
    });
    await waitFor(() => expect(tauriMocks.parseMidiStructure).toHaveBeenCalled());
    await act(async () => result.current.engine.clearSong());
    await act(async () => {
      parse.reject("bad file");
      await running;
    });
    expect(result.current.engine.loadError).toBeNull();
  });

  it("opening another save replaces the first one completely", async () => {
    const { result } = renderEngine();
    await loadAndEdit(result);
    tauriMocks.loadSaveForEdit.mockResolvedValue(
      plan({
        midi_file: "/music/other.mid",
        settings: toBackendConfig({ ...DEFAULT_CONFIG, tempo: 50 }, "/music/other.mid"),
        tracks: [{ index: 2, role: "Left Hand", name: "Bass", note_count: 7 }],
      }),
    );
    await loadAndEdit(result);
    expect(result.current.engine.fileName).toBe("other.mid");
    expect(result.current.engine.parts.map((p) => p.name)).toEqual(["Bass"]);
    expect(result.current.playbackConfig.config.tempo).toBe(50);
    expect(tauriMocks.compileNotes.mock.calls[1][1]).toBe("/music/other.mid");
  });
});

describe("PlaybackEngineContext Load and Edit (preview mode, isTauri() = false)", () => {
  it("logs unavailability and does not call the backend", async () => {
    const { result } = renderEngine();
    await act(async () => result.current.engine.loadSaveForEditing("/saves/x.json", "x"));
    expect(result.current.log.entries.some((e) => e.line.toLowerCase().includes("unavailable"))).toBe(true);
    expect(tauriMocks.loadSaveForEdit).not.toHaveBeenCalled();
    expect(tauriMocks.parseMidiStructure).not.toHaveBeenCalled();
  });
});

describe("PlaybackEngineContext playback start failures (Tauri mode)", () => {
  const ACCESS_MESSAGE =
    "HuMidi cannot send key presses because it has no access to /dev/uinput. Run these two commands in a terminal, then press Play again: sudo modprobe uinput && sudo chmod 0666 /dev/uinput. Details: no display";
  const pedalResult = { pedal_intervals: [], curve_on: [], curve_off: [], confidence: [], confidence_fps: PEDAL_FPS };
  const sheetTimeline = {
    final_notes: [],
    played_notes: [],
    total_dur: 0.25,
    tempo_events: [[0, 428_571]],
    time_signatures: [],
    measure_boundaries: [[0, 0.25]],
  };

  beforeEach(() => {
    tauriMocks.isTauri.mockReturnValue(true);
    tauriMocks.compilePedal.mockResolvedValue(pedalResult);
    tauriMocks.compileNotesFromSheet.mockResolvedValue(sheetTimeline);
    tauriMocks.seekPlayback.mockResolvedValue(undefined);
  });

  it("starts with no playback error", () => {
    const { result } = renderEngine();
    expect(result.current.engine.playbackError).toBeNull();
  });

  it("a failure to start playback is kept for the user, unchanged, as well as logged", async () => {
    tauriMocks.startPlayback.mockRejectedValue(ACCESS_MESSAGE);
    const { result } = renderEngine();
    await act(async () => result.current.engine.play());
    expect(result.current.engine.playbackError).toBe(ACCESS_MESSAGE);
    expect(result.current.log.entries.some((e) => e.level === "WARN" && e.line.includes("Failed to start playback"))).toBe(
      true,
    );
  });

  it("an error object is turned into its text", async () => {
    tauriMocks.startPlayback.mockRejectedValue(new Error("boom"));
    const { result } = renderEngine();
    await act(async () => result.current.engine.play());
    expect(result.current.engine.playbackError).toContain("boom");
  });

  it("blocked input keeps its own warning and raises no playback error", async () => {
    tauriMocks.startPlayback.mockRejectedValue(`${BLOCKED_INPUT_PREFIX}event #2 sends the unknown pedal command 'enter'`);
    const { result } = renderEngine();
    await act(async () => result.current.engine.play());
    expect(result.current.engine.blockedInput).not.toBeNull();
    expect(result.current.engine.playbackError).toBeNull();
  });

  it("dismissing the playback error clears it", async () => {
    tauriMocks.startPlayback.mockRejectedValue(ACCESS_MESSAGE);
    const { result } = renderEngine();
    await act(async () => result.current.engine.play());
    act(() => result.current.engine.dismissPlaybackError());
    expect(result.current.engine.playbackError).toBeNull();
  });

  it("pressing Play again clears the old error when playback starts", async () => {
    tauriMocks.startPlayback.mockRejectedValueOnce(ACCESS_MESSAGE).mockResolvedValue(undefined);
    const { result } = renderEngine();
    await act(async () => result.current.engine.play());
    expect(result.current.engine.playbackError).toBe(ACCESS_MESSAGE);
    await act(async () => result.current.engine.play());
    expect(result.current.engine.playbackError).toBeNull();
  });

  async function renderSettled() {
    const rendered = renderEngine();
    await waitFor(() => expect(tauriMocks.checkAccessibilityPermission).toHaveBeenCalledTimes(1));
    await act(async () => {});
    tauriMocks.checkAccessibilityPermission.mockClear();
    return rendered;
  }

  it("starts with no missing accessibility permission", async () => {
    const { result } = await renderSettled();
    expect(result.current.engine.accessibilityMissing).toBe(false);
    expect(result.current.engine.accessibilityNotice).toBe(false);
  });

  it("pressing Play checks the accessibility permission before anything is compiled or started", async () => {
    const { result } = await renderSettled();
    await act(async () => result.current.engine.play());
    expect(tauriMocks.checkAccessibilityPermission).toHaveBeenCalledTimes(1);
    expect(tauriMocks.checkAccessibilityPermission.mock.invocationCallOrder[0]).toBeLessThan(
      tauriMocks.compilePedal.mock.invocationCallOrder[0],
    );
    expect(tauriMocks.checkAccessibilityPermission.mock.invocationCallOrder[0]).toBeLessThan(
      tauriMocks.startPlayback.mock.invocationCallOrder[0],
    );
    expect(result.current.engine.accessibilityMissing).toBe(false);
  });

  it("a missing accessibility permission stops Play before the pedal is compiled or playback starts", async () => {
    tauriMocks.checkAccessibilityPermission.mockResolvedValue("denied");
    const { result } = await renderSettled();
    await act(async () => result.current.engine.play());
    expect(result.current.engine.accessibilityMissing).toBe(true);
    expect(tauriMocks.compilePedal).not.toHaveBeenCalled();
    expect(tauriMocks.startPlayback).not.toHaveBeenCalled();
    expect(result.current.engine.playbackError).toBeNull();
  });

  it("pressing Play again checks again and starts once the permission has been granted", async () => {
    tauriMocks.startPlayback.mockResolvedValue(undefined);
    const { result } = await renderSettled();
    tauriMocks.checkAccessibilityPermission.mockResolvedValueOnce("denied");
    await act(async () => result.current.engine.play());
    expect(result.current.engine.accessibilityMissing).toBe(true);
    await act(async () => result.current.engine.play());
    expect(tauriMocks.checkAccessibilityPermission).toHaveBeenCalledTimes(2);
    expect(result.current.engine.accessibilityMissing).toBe(false);
    expect(result.current.engine.accessibilityNotice).toBe(false);
    expect(tauriMocks.startPlayback).toHaveBeenCalledTimes(1);
  });

  it("pressing Play while still denied keeps the dialog up and starts nothing", async () => {
    tauriMocks.checkAccessibilityPermission.mockResolvedValue("denied");
    const { result } = await renderSettled();
    await act(async () => result.current.engine.play());
    await act(async () => result.current.engine.play());
    expect(tauriMocks.checkAccessibilityPermission).toHaveBeenCalledTimes(2);
    expect(result.current.engine.accessibilityMissing).toBe(true);
    expect(tauriMocks.startPlayback).not.toHaveBeenCalled();
  });

  it("dismissing the accessibility dialog clears it", async () => {
    tauriMocks.checkAccessibilityPermission.mockResolvedValue("denied");
    const { result } = await renderSettled();
    await act(async () => result.current.engine.play());
    act(() => result.current.engine.dismissAccessibilityMissing());
    expect(result.current.engine.accessibilityMissing).toBe(false);
  });

  it("a failed permission check does not block playback, the backend still enforces it", async () => {
    const { result } = await renderSettled();
    tauriMocks.checkAccessibilityPermission.mockRejectedValue(new Error("no backend"));
    tauriMocks.startPlayback.mockResolvedValue(undefined);
    await act(async () => result.current.engine.play());
    expect(result.current.engine.accessibilityMissing).toBe(false);
    expect(tauriMocks.startPlayback).toHaveBeenCalledTimes(1);
  });

  it("outside the desktop app neither startup nor Play asks for the accessibility permission", async () => {
    tauriMocks.isTauri.mockReturnValue(false);
    const { result } = renderEngine();
    await act(async () => result.current.engine.play());
    expect(tauriMocks.checkAccessibilityPermission).not.toHaveBeenCalled();
    expect(result.current.engine.accessibilityNotice).toBe(false);
  });

  it("startup shows the accessibility notice when the permission is missing", async () => {
    tauriMocks.checkAccessibilityPermission.mockResolvedValue("denied");
    const { result } = renderEngine();
    await waitFor(() => expect(result.current.engine.accessibilityNotice).toBe(true));
    expect(result.current.engine.accessibilityMissing).toBe(false);
  });

  it("startup shows no accessibility notice when the permission is granted", async () => {
    const { result } = renderEngine();
    await waitFor(() => expect(tauriMocks.checkAccessibilityPermission).toHaveBeenCalledTimes(1));
    await act(async () => {});
    expect(result.current.engine.accessibilityNotice).toBe(false);
  });

  it("startup shows no accessibility notice when the check fails", async () => {
    tauriMocks.checkAccessibilityPermission.mockRejectedValue(new Error("no backend"));
    const { result } = renderEngine();
    await waitFor(() => expect(tauriMocks.checkAccessibilityPermission).toHaveBeenCalledTimes(1));
    await act(async () => {});
    expect(result.current.engine.accessibilityNotice).toBe(false);
  });

  it("dismissing the accessibility notice clears it until the next startup", async () => {
    tauriMocks.checkAccessibilityPermission.mockResolvedValue("denied");
    const first = renderEngine();
    await waitFor(() => expect(first.result.current.engine.accessibilityNotice).toBe(true));
    act(() => first.result.current.engine.dismissAccessibilityNotice());
    expect(first.result.current.engine.accessibilityNotice).toBe(false);
    first.unmount();
    const second = renderEngine();
    await waitFor(() => expect(second.result.current.engine.accessibilityNotice).toBe(true));
  });

  it("a granted permission found by Play removes the notice, and a denied one brings it back", async () => {
    tauriMocks.checkAccessibilityPermission.mockResolvedValueOnce("denied").mockResolvedValueOnce("granted").mockResolvedValue("denied");
    tauriMocks.startPlayback.mockResolvedValue(undefined);
    const { result } = renderEngine();
    await waitFor(() => expect(result.current.engine.accessibilityNotice).toBe(true));
    await act(async () => result.current.engine.play());
    expect(result.current.engine.accessibilityNotice).toBe(false);
    await act(async () => result.current.engine.play());
    expect(result.current.engine.accessibilityNotice).toBe(true);
  });

  it("loading a sheet never starts playback, so it raises no playback error", async () => {
    tauriMocks.startPlayback.mockRejectedValue(ACCESS_MESSAGE);
    const { result } = renderEngine();
    await act(async () => result.current.engine.loadTranslatedSheet("y y y", 140));
    expect(tauriMocks.startPlayback).not.toHaveBeenCalled();
    expect(result.current.engine.playbackError).toBeNull();
  });

  it("a sheet that cannot be compiled is not a playback error", async () => {
    tauriMocks.compileNotesFromSheet.mockRejectedValue(new Error("Sheet produced zero playable notes."));
    const { result } = renderEngine();
    await act(async () => result.current.engine.loadTranslatedSheet("~~~", 120));
    expect(result.current.engine.playbackError).toBeNull();
  });
});

describe("PlaybackEngineContext save overwrite flag", () => {
  beforeEach(() => {
    tauriMocks.isTauri.mockReturnValue(true);
    tauriMocks.parseMidiStructure.mockResolvedValue({ tracks: [], initial_bpm: 120 });
    tauriMocks.savePlayback.mockResolvedValue("/saves/x.json");
  });

  it("save sends overwrite false unless asked", async () => {
    const { result } = renderEngine();
    await act(async () => result.current.engine.loadFile("/real/song.mid", "song.mid"));
    await act(async () => {
      await result.current.engine.save("name");
    });
    expect(tauriMocks.savePlayback.mock.calls[0][5]).toBe(false);
  });

  it("save sends overwrite true when asked", async () => {
    const { result } = renderEngine();
    await act(async () => result.current.engine.loadFile("/real/song.mid", "song.mid"));
    await act(async () => {
      await result.current.engine.save("name", true);
    });
    expect(tauriMocks.savePlayback.mock.calls[0][5]).toBe(true);
  });
});

describe("PlaybackEngineContext Load with the current settings (Tauri mode)", () => {
  const SAVE_PATH = "/saves/song.json";
  const MIDI = "/music/song.mid";
  const SAVED_CURVE = [{ time: 0, value: 0.6 }];
  const CURRENT_TEMPO = 150;
  const CURRENT_TRANSPOSE = 5;
  const SAVED_TEMPO = 80;
  const SAVED_ARTICULATION = 90;
  const parsed = {
    tracks: [
      { index: 1, name: "Piano", note_count: 12, instrument_name: "Piano", is_drum: false },
      { index: 2, name: "Bass", note_count: 7, instrument_name: "Piano", is_drum: false },
    ],
    initial_bpm: 120,
  };
  const timeline = {
    final_notes: [],
    played_notes: [],
    total_dur: 10,
    tempo_events: [[0, 500_000]],
    time_signatures: [],
    measure_boundaries: [[0, 2]],
  };
  const pedal = { pedal_intervals: [[0, 1]], curve_on: SAVED_CURVE, curve_off: SAVED_CURVE, confidence: [], confidence_fps: 10 };
  const resumed = {
    ...NO_SAVED_CURVES,
    pedal_intervals: [],
    final_notes: [],
    played_notes: [],
    total_dur: 1,
    tempo_events: [],
    time_signatures: [],
    measure_boundaries: [],
    track_count: 1,
    pedal_count: 0,
  };

  function plan(patch: Partial<SaveEditPlan> = {}): SaveEditPlan {
    const saved = {
      ...DEFAULT_CONFIG,
      tempo: SAVED_TEMPO,
      articulation: SAVED_ARTICULATION,
      vary_articulation: true,
      pedal_curve_on: SAVED_CURVE,
      pedal_curve_off: SAVED_CURVE,
    };
    return {
      midi_file: MIDI,
      settings: toBackendConfig(saved, MIDI),
      tracks: [
        { index: 1, role: "Right Hand", name: "Piano", note_count: 12 },
        { index: 2, role: "Left Hand", name: "Bass", note_count: 7 },
      ],
      legacy_pedal_thresholds: false,
      ...patch,
    };
  }

  beforeEach(() => {
    tauriMocks.isTauri.mockReturnValue(true);
    tauriMocks.loadSaveForEdit.mockReset().mockResolvedValue(plan());
    tauriMocks.parseMidiStructure.mockResolvedValue(parsed);
    tauriMocks.compileNotes.mockResolvedValue(timeline);
    tauriMocks.compilePedal.mockResolvedValue(pedal);
    tauriMocks.resumeFromSave.mockResolvedValue(resumed);
    tauriMocks.stopPlayback.mockResolvedValue(undefined);
  });

  async function loadWithCurrent(result: ReturnType<typeof renderEngine>["result"]) {
    act(() => result.current.playbackConfig.updateConfig({ tempo: CURRENT_TEMPO, transpose: CURRENT_TRANSPOSE }));
    await act(async () => result.current.engine.loadSaveWithCurrentSettings(SAVE_PATH, "song"));
  }

  it("opens the MIDI file and track selection the save names", async () => {
    const { result } = renderEngine();
    await loadWithCurrent(result);
    expect(tauriMocks.loadSaveForEdit).toHaveBeenCalledWith(SAVE_PATH);
    expect(result.current.engine.fileName).toBe("song.mid");
    expect(result.current.engine.midiFilePath).toBe(MIDI);
    const [, midiFile, selectedTracksInfo] = tauriMocks.compileNotes.mock.calls[0];
    expect(midiFile).toBe(MIDI);
    expect(selectedTracksInfo).toEqual([
      [1, "Right Hand"],
      [2, "Left Hand"],
    ]);
    expect(result.current.engine.hasCompiledNotes).toBe(true);
    expect(result.current.engine.hasCompiledPedal).toBe(true);
  });

  it("compiles with the settings in use now, not the ones recorded in the save", async () => {
    const { result } = renderEngine();
    await loadWithCurrent(result);
    const [config] = tauriMocks.compileNotes.mock.calls[0];
    expect(config.tempo).toBe(CURRENT_TEMPO);
    expect(config.transpose).toBe(CURRENT_TRANSPOSE);
    expect(config.vary_articulation).toBe(false);
    expect(config.articulation).not.toBe(SAVED_ARTICULATION);
    expect(result.current.playbackConfig.config.tempo).toBe(CURRENT_TEMPO);
    expect(result.current.playbackConfig.config.vary_articulation).toBe(false);
  });

  it("generates the pedal fresh instead of reusing the saved curves", async () => {
    const { result } = renderEngine();
    await loadWithCurrent(result);
    const [config] = tauriMocks.compilePedal.mock.calls[0];
    expect(config.pedal_curve_on).toEqual([]);
    expect(config.pedal_curve_off).toEqual([]);
    expect(config.tempo).toBe(CURRENT_TEMPO);
  });

  it("does not raise the older save notice and leaves nothing waiting to be applied", async () => {
    tauriMocks.loadSaveForEdit.mockResolvedValue(plan({ legacy_pedal_thresholds: true }));
    const { result } = renderEngine();
    await loadWithCurrent(result);
    expect(result.current.engine.legacyThresholdNotice).toBe(false);
    expect(result.current.engine.configDirty).toBe(false);
  });

  it("plays the save as it was saved when the save cannot be reopened, without an error window", async () => {
    tauriMocks.loadSaveForEdit.mockRejectedValue("The MIDI file for this save was not found.");
    const { result } = renderEngine();
    await loadWithCurrent(result);
    expect(tauriMocks.resumeFromSave).toHaveBeenCalledWith(SAVE_PATH);
    expect(tauriMocks.compileNotes).not.toHaveBeenCalled();
    expect(result.current.engine.loadError).toBeNull();
    expect(result.current.engine.hasCompiledNotes).toBe(true);
    expect(result.current.log.entries.some((e) => e.line.includes("The MIDI file for this save was not found."))).toBe(true);
  });

  it("plays the save as it was saved when its MIDI file cannot be read", async () => {
    tauriMocks.parseMidiStructure.mockRejectedValue("bad file");
    const { result } = renderEngine();
    await loadWithCurrent(result);
    expect(tauriMocks.resumeFromSave).toHaveBeenCalledWith(SAVE_PATH);
    expect(result.current.engine.loadError).toBeNull();
    expect(result.current.log.entries.some((e) => e.line.includes("bad file"))).toBe(true);
  });

  it("stops a song that is playing before it loads the save", async () => {
    const { result } = renderEngine();
    await waitFor(() => expect(eventHandlers.has("playback_started")).toBe(true));
    await act(async () => {
      eventHandlers.get("playback_started")?.(null);
    });
    await loadWithCurrent(result);
    expect(tauriMocks.stopPlayback).toHaveBeenCalledTimes(1);
    expect(tauriMocks.stopPlayback.mock.invocationCallOrder[0]).toBeLessThan(
      tauriMocks.loadSaveForEdit.mock.invocationCallOrder[0],
    );
  });

  it("does not stop anything when nothing is playing", async () => {
    const { result } = renderEngine();
    await loadWithCurrent(result);
    expect(tauriMocks.stopPlayback).not.toHaveBeenCalled();
  });

  it("drops the load, without falling back, when the song is cleared while the MIDI is being read", async () => {
    let finish!: (value: typeof parsed) => void;
    tauriMocks.parseMidiStructure.mockReturnValue(new Promise<typeof parsed>((resolve) => (finish = resolve)));
    const { result } = renderEngine();
    let running!: Promise<void>;
    act(() => {
      running = result.current.engine.loadSaveWithCurrentSettings(SAVE_PATH, "song");
    });
    await waitFor(() => expect(tauriMocks.parseMidiStructure).toHaveBeenCalled());
    await act(async () => result.current.engine.clearSong());
    await act(async () => {
      finish(parsed);
      await running;
    });
    expect(tauriMocks.compileNotes).not.toHaveBeenCalled();
    expect(tauriMocks.resumeFromSave).not.toHaveBeenCalled();
    expect(result.current.engine.fileName).toBe("");
  });

  it("does not fall back when a MIDI read failure arrives after the song was cleared", async () => {
    let fail!: (reason: string) => void;
    tauriMocks.parseMidiStructure.mockReturnValue(new Promise<typeof parsed>((_, reject) => (fail = reject)));
    const { result } = renderEngine();
    let running!: Promise<void>;
    act(() => {
      running = result.current.engine.loadSaveWithCurrentSettings(SAVE_PATH, "song");
    });
    await waitFor(() => expect(tauriMocks.parseMidiStructure).toHaveBeenCalled());
    await act(async () => result.current.engine.clearSong());
    await act(async () => {
      fail("bad file");
      await running;
    });
    expect(tauriMocks.resumeFromSave).not.toHaveBeenCalled();
  });

  it("does not generate the pedal when the notes fail to compile", async () => {
    tauriMocks.compileNotes.mockRejectedValue(new Error("boom"));
    const { result } = renderEngine();
    await loadWithCurrent(result);
    expect(tauriMocks.compilePedal).not.toHaveBeenCalled();
  });

  it("is unavailable outside the desktop app", async () => {
    tauriMocks.isTauri.mockReturnValue(false);
    const { result } = renderEngine();
    await act(async () => result.current.engine.loadSaveWithCurrentSettings(SAVE_PATH, "song"));
    expect(tauriMocks.loadSaveForEdit).not.toHaveBeenCalled();
    expect(tauriMocks.resumeFromSave).not.toHaveBeenCalled();
    expect(result.current.log.entries.some((e) => e.line.toLowerCase().includes("unavailable"))).toBe(true);
  });
});

describe("PlaybackEngineProvider finishedCount", () => {
  it("starts at zero and counts each time a song plays to its end", async () => {
    tauriMocks.isTauri.mockReturnValue(true);
    const { result } = renderEngine();
    await waitFor(() => expect(eventHandlers.has("playback_finished")).toBe(true));
    expect(result.current.engine.finishedCount).toBe(0);
    await act(async () => eventHandlers.get("playback_finished")!(null));
    expect(result.current.engine.finishedCount).toBe(1);
    await act(async () => eventHandlers.get("playback_finished")!(null));
    expect(result.current.engine.finishedCount).toBe(2);
  });

  it("does not count a song that was only started or stopped by the person", async () => {
    tauriMocks.isTauri.mockReturnValue(true);
    tauriMocks.stopPlayback.mockResolvedValue(undefined);
    const { result } = renderEngine();
    await waitFor(() => expect(eventHandlers.has("playback_started")).toBe(true));
    await act(async () => eventHandlers.get("playback_started")!(null));
    await act(async () => result.current.engine.stop());
    expect(result.current.engine.finishedCount).toBe(0);
  });
});

describe("PlaybackEngineContext loading notes before the last step", () => {
  const TIMELINE = {
    final_notes: [{ id: 0, pitch: 60, velocity: 80, start_time: 0, duration: 1, hand: "left", original_track_index: 0, channel: 0 }],
    played_notes: [{ id: 0, pitch: 60, velocity: 80, start_time: 0, duration: 1, hand: "left", original_track_index: 0, channel: 0 }],
    total_dur: 10,
    tempo_events: [[0, 500_000]],
    time_signatures: [[0, 4, 4]],
    measure_boundaries: [[0, 2]],
  };
  const CURVE = [{ time: 0, value: 0.5 }];
  const PEDAL = { pedal_intervals: [[0, 1]], curve_on: CURVE, curve_off: CURVE, confidence: [], confidence_fps: PEDAL_FPS };
  const AUTO: [number, string][] = [[0, "Auto-Detect"]];
  const SELECT = [{ index: 0, role: "Auto-Detect" as const }];

  beforeEach(() => {
    tauriMocks.isTauri.mockReturnValue(true);
    tauriMocks.parseMidiStructure.mockResolvedValue({
      tracks: [
        { index: 0, name: "Melody", note_count: 50, instrument_name: "Piano", is_drum: false },
        { index: 1, name: "Bass", note_count: 20, instrument_name: "Piano", is_drum: false },
      ],
      initial_bpm: 120,
    });
    tauriMocks.compileNotes.mockResolvedValue(TIMELINE);
    tauriMocks.compilePedal.mockResolvedValue(PEDAL);
  });

  async function loaded() {
    const view = renderEngine();
    await act(async () => view.result.current.engine.loadFile("/real/song.mid", "song.mid"));
    return view;
  }

  it("compiles the notes when none are compiled yet and reports success", async () => {
    const { result } = await loaded();
    let ok = false;
    await act(async () => {
      ok = await result.current.engine.ensureNotes(SELECT, true);
    });
    expect(ok).toBe(true);
    expect(tauriMocks.compileNotes).toHaveBeenCalledTimes(1);
    expect(tauriMocks.compileNotes.mock.calls[0][2]).toEqual(AUTO);
    expect(result.current.engine.hasCompiledNotes).toBe(true);
  });

  it("does not compile again for the same parts when the settings did not change", async () => {
    const { result } = await loaded();
    await act(async () => void (await result.current.engine.ensureNotes(SELECT, true)));
    let ok = false;
    await act(async () => {
      ok = await result.current.engine.ensureNotes(SELECT, true);
    });
    expect(ok).toBe(true);
    expect(tauriMocks.compileNotes).toHaveBeenCalledTimes(1);
  });

  it("does not compile twice when called back to back before the screen has updated", async () => {
    const { result } = await loaded();
    await act(async () => {
      await result.current.engine.ensureNotes(SELECT, true);
      await result.current.engine.ensureNotes(SELECT, true);
    });
    expect(tauriMocks.compileNotes).toHaveBeenCalledTimes(1);
  });

  it("compiles from scratch when the parts changed, and drops the generated pedal", async () => {
    const { result } = await loaded();
    await act(async () => void (await result.current.engine.ensureNotes(SELECT, true)));
    await act(async () => result.current.engine.generatePedal());
    expect(result.current.engine.hasCompiledPedal).toBe(true);
    await act(async () =>
      void (await result.current.engine.ensureNotes(
        [
          { index: 0, role: "Left Hand" },
          { index: 1, role: "Right Hand" },
        ],
        true,
      )),
    );
    expect(tauriMocks.compileNotes).toHaveBeenCalledTimes(2);
    expect(tauriMocks.compileNotes.mock.calls[1][2]).toEqual([
      [0, "Left Hand"],
      [1, "Right Hand"],
    ]);
    expect(result.current.engine.hasCompiledPedal).toBe(false);
    expect(result.current.playbackConfig.config.pedal_curve_on).toEqual(DEFAULT_CONFIG.pedal_curve_on);
  });

  it("leaves compiled notes alone when the settings changed but a recompile was not asked for", async () => {
    const { result } = await loaded();
    await act(async () => void (await result.current.engine.ensureNotes(SELECT, false)));
    act(() => result.current.playbackConfig.updateConfig({ tempo: 120 }));
    await act(async () => void (await result.current.engine.ensureNotes(SELECT, false)));
    expect(tauriMocks.compileNotes).toHaveBeenCalledTimes(1);
  });

  it("recompiles with the new settings and keeps the edited pedal curves when asked to", async () => {
    const { result } = await loaded();
    await act(async () => void (await result.current.engine.ensureNotes(SELECT, false)));
    await act(async () => result.current.engine.generatePedal());
    expect(result.current.playbackConfig.config.pedal_curve_on).toEqual(CURVE);
    act(() => result.current.playbackConfig.updateConfig({ tempo: 120 }));
    await act(async () => void (await result.current.engine.ensureNotes(SELECT, true)));
    expect(tauriMocks.compileNotes).toHaveBeenCalledTimes(2);
    expect(tauriMocks.compileNotes.mock.calls[1][0].tempo).toBe(120);
    expect(result.current.playbackConfig.config.pedal_curve_on).toEqual(CURVE);
    expect(result.current.engine.hasCompiledPedal).toBe(false);
  });

  it("reports failure when the compile fails", async () => {
    tauriMocks.compileNotes.mockRejectedValue(new Error("bad midi"));
    const { result } = await loaded();
    let ok = true;
    await act(async () => {
      ok = await result.current.engine.ensureNotes(SELECT, true);
    });
    expect(ok).toBe(false);
    expect(result.current.engine.hasCompiledNotes).toBe(false);
  });

  it("marks the pedal stale only when the settings changed after it was generated", async () => {
    const { result } = await loaded();
    await act(async () => void (await result.current.engine.ensureNotes(SELECT, false)));
    act(() => result.current.playbackConfig.updateConfig({ tempo: 120 }));
    expect(result.current.engine.pedalStale).toBe(false);
    act(() => result.current.playbackConfig.updateConfig({ tempo: 100 }));
    await act(async () => result.current.engine.generatePedal());
    expect(result.current.engine.pedalStale).toBe(false);
    act(() => result.current.playbackConfig.updateConfig({ vary_timing: !result.current.playbackConfig.config.vary_timing }));
    expect(result.current.engine.pedalStale).toBe(true);
    act(() => result.current.playbackConfig.updateConfig({ vary_timing: !result.current.playbackConfig.config.vary_timing }));
    expect(result.current.engine.pedalStale).toBe(false);
  });

  it("waits for a compile that is already running instead of starting a second one", async () => {
    const compile = deferred<typeof TIMELINE>();
    tauriMocks.compileNotes.mockReturnValue(compile.promise);
    const { result } = await loaded();
    let first!: Promise<boolean>;
    let second!: Promise<boolean>;
    act(() => {
      first = result.current.engine.ensureNotes(SELECT, false);
      second = result.current.engine.ensureNotes(SELECT, true);
    });
    await act(async () => {
      compile.resolve(TIMELINE);
      await Promise.all([first, second]);
    });
    expect(tauriMocks.compileNotes).toHaveBeenCalledTimes(1);
    expect(result.current.engine.hasCompiledNotes).toBe(true);
  });

  it("clearing the song while a parts compile is running drops the late result", async () => {
    const compile = deferred<typeof TIMELINE>();
    tauriMocks.compileNotes.mockReturnValue(compile.promise);
    const { result } = await loaded();
    let running!: Promise<boolean>;
    act(() => {
      running = result.current.engine.ensureNotes(SELECT, true);
    });
    await act(async () => result.current.engine.clearSong());
    await act(async () => {
      compile.resolve(TIMELINE);
      await running;
    });
    expect(result.current.engine.hasCompiledNotes).toBe(false);
    expect(result.current.engine.finalNotes).toHaveLength(0);
  });
});
