import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "../../App";

const tauriApi = vi.hoisted(() => ({
  invoke: vi.fn<(command: string, args?: Record<string, unknown>) => Promise<unknown>>(),
  listen: vi.fn(async () => () => {}),
  getVersion: vi.fn(async () => "0.0.0"),
  windowHandle: {
    setAlwaysOnTop: vi.fn(async () => {}),
    setSize: vi.fn(async () => {}),
    innerSize: vi.fn(async () => ({ width: 0, height: 0 })),
    scaleFactor: vi.fn(async () => 1),
    onResized: vi.fn(async () => () => {}),
  },
}));

vi.mock("@tauri-apps/api/core", () => ({ invoke: tauriApi.invoke }));
vi.mock("@tauri-apps/api/event", () => ({ listen: tauriApi.listen }));
vi.mock("@tauri-apps/api/app", () => ({ getVersion: tauriApi.getVersion }));
vi.mock("@tauri-apps/api/window", () => ({
  getCurrentWindow: () => tauriApi.windowHandle,
  LogicalSize: class {
    constructor(
      public width: number,
      public height: number,
    ) {}
  },
}));
vi.mock("@tauri-apps/plugin-dialog", () => ({ open: vi.fn(), save: vi.fn() }));
vi.mock("@tauri-apps/plugin-opener", () => ({ openUrl: vi.fn(), openPath: vi.fn() }));

const SONG_ID = "song-1";
const SAVE_PATH = "C:/saves/first.json";
const RENDER_BUDGET = 200;

const PLAYLIST = { id: "p1", name: "Mix", songIds: [SONG_ID], shuffle: false };
const SAVE = {
  path: SAVE_PATH,
  filename: "first.json",
  song_id: SONG_ID,
  song_name: "song.mid",
  created: "2026-10-01T10:00:00+00:00",
};
const RESUMED = {
  final_notes: [],
  played_notes: [],
  total_dur: 10,
  tempo_events: [[0, 500000]],
  time_signatures: [],
  measure_boundaries: [[0, 2]],
  pedal_intervals: [],
  pedal_curve_on: [],
  pedal_curve_off: [],
  legacy_pedal_thresholds: false,
  track_count: 1,
  pedal_count: 0,
};

function answers(overrides: Record<string, () => unknown> = {}) {
  const table: Record<string, () => unknown> = {
    load_app_config: () => ({ ui_playlists: [PLAYLIST] }),
    get_save_dir: () => "C:/saves",
    list_saves: () => [SAVE],
    get_song_thumbnails: () => ({}),
    list_song_folders: () => [{ song_id: SONG_ID, name: "Song", midi_path: "C:/music/song.mid", source: "midi" }],
    resume_from_save: () => RESUMED,
    ...overrides,
  };
  tauriApi.invoke.mockImplementation(async (command: string) => table[command]?.());
}

function calls(command: string) {
  return tauriApi.invoke.mock.calls.filter(([name]) => name === command);
}

beforeEach(() => {
  (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {};
  tauriApi.invoke.mockReset();
});

afterEach(() => {
  delete (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__;
});

describe("pressing Play in a playlist", () => {
  it("resumes the stored save once and settles instead of looping", async () => {
    answers();
    render(<App />);
    fireEvent.click(await screen.findByRole("button", { name: "Playlist Mix" }));
    const play = (await screen.findAllByRole("button", { name: "Play" })).find((b) => b.closest(".playlist-page"))!;
    await waitFor(() => expect((play as HTMLButtonElement).disabled).toBe(false));
    await act(async () => {
      fireEvent.click(play);
    });
    await waitFor(() => expect(calls("resume_from_save")).toHaveLength(1));
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, RENDER_BUDGET));
    });
    expect(calls("resume_from_save")).toHaveLength(1);
    expect(calls("list_saves").length).toBeLessThan(RENDER_BUDGET);
  });

  describe("a song without a save", () => {
    const sheetAnswers = () => {
      let saved = false;
      answers({
        list_saves: () => (saved ? [SAVE] : []),
        list_song_folders: () => [{ song_id: SONG_ID, name: "Song", midi_path: null, source: "text_sheet" }],
        get_song_sheet: () => ({ text: "a b c", bpm: 90 }),
        compile_notes_from_sheet: () => ({ final_notes: [], played_notes: [], total_dur: 10, tempo_events: [[0, 500000]], time_signatures: [], measure_boundaries: [[0, 2]] }),
        compile_pedal: () => ({ pedal_intervals: [], curve_on: [], curve_off: [], confidence: [], confidence_fps: 50 }),
        save_playback: () => {
          saved = true;
          return SAVE_PATH;
        },
      });
    };

    async function pressPlay() {
      render(<App />);
      fireEvent.click(await screen.findByRole("button", { name: "Playlist Mix" }));
      const play = (await screen.findAllByRole("button", { name: "Play" })).find((b) => b.closest(".playlist-page"))!;
      await waitFor(() => expect((play as HTMLButtonElement).disabled).toBe(false));
      await act(async () => {
        fireEvent.click(play);
      });
    }

    it("asks before doing anything and plays nothing when cancelled", async () => {
      sheetAnswers();
      await pressPlay();
      expect(await screen.findByText(/1 song in this playlist has no save yet/)).toBeTruthy();
      fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, RENDER_BUDGET));
      });
      expect(screen.queryByText(/has no save yet/)).toBeNull();
      expect(calls("compile_notes_from_sheet")).toHaveLength(0);
      expect(calls("resume_from_save")).toHaveLength(0);
    });

    it("sets up the songs, saves them and then plays from the saves, leaving the app usable", async () => {
      sheetAnswers();
      await pressPlay();
      fireEvent.click(await screen.findByRole("button", { name: "Set up" }));
      await waitFor(() => expect(calls("save_playback")).toHaveLength(1));
      await waitFor(() => expect(calls("resume_from_save")).toHaveLength(1));
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, RENDER_BUDGET));
      });
      expect(calls("save_playback")).toHaveLength(1);
      expect(calls("resume_from_save")).toHaveLength(1);
      await waitFor(() => expect(calls("start_playback")).toHaveLength(1));
      expect(screen.queryByText(/Generating saves/)).toBeNull();
      expect(document.querySelector(".app-topbar")!.hasAttribute("inert")).toBe(false);
    });

    it("walks a MIDI song through the setup flow once, saves it and then plays it", async () => {
      let saved = false;
      answers({
        list_saves: () => (saved ? [SAVE] : []),
        parse_midi_structure: () => ({ tracks: [{ index: 1, name: "Piano", note_count: 12, instrument_name: "Piano", is_drum: false }], initial_bpm: 120 }),
        compile_notes: () => ({ final_notes: [], played_notes: [], total_dur: 10, tempo_events: [[0, 500000]], time_signatures: [], measure_boundaries: [[0, 2]] }),
        compile_pedal: () => ({ pedal_intervals: [[0, 1]], curve_on: [], curve_off: [], confidence: [], confidence_fps: 50 }),
        save_playback: () => {
          saved = true;
          return SAVE_PATH;
        },
      });
      await pressPlay();
      fireEvent.click(await screen.findByRole("button", { name: "Set up" }));
      const labels: string[] = [];
      for (let step = 0; step < 8 && calls("save_playback").length === 0; step += 1) {
        const advance = await waitFor(() => {
          const button = document.querySelector(".drawer[data-state='open'] .drawer__cancel + .btn--accent");
          if (!button) throw new Error("no flow button yet");
          return button;
        });
        labels.push(advance.textContent ?? "");
        await act(async () => {
          fireEvent.click(advance);
        });
      }
      expect(labels[labels.length - 1]).toBe("Generate and play playlist");
      await waitFor(() => expect(calls("save_playback")).toHaveLength(1));
      await waitFor(() => expect(calls("resume_from_save")).toHaveLength(1));
      await waitFor(() => expect(calls("start_playback")).toHaveLength(1));
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, RENDER_BUDGET));
      });
      expect(calls("start_playback")).toHaveLength(1);
      expect(calls("resume_from_save")).toHaveLength(1);
      expect(document.querySelector(".app-topbar")!.hasAttribute("inert")).toBe(false);
    });

    it("the Generate saves button sets songs up without playing them", async () => {
      sheetAnswers();
      render(<App />);
      fireEvent.click(await screen.findByRole("button", { name: "Playlist Mix" }));
      fireEvent.click(await screen.findByRole("button", { name: "Generate saves" }));
      await waitFor(() => expect(calls("save_playback")).toHaveLength(1));
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, RENDER_BUDGET));
      });
      expect(calls("resume_from_save")).toHaveLength(0);
      expect(calls("start_playback")).toHaveLength(0);
    });
  });

  it("pressing Play on a playlist whose saves all exist starts playing the first one", async () => {
    answers();
    render(<App />);
    fireEvent.click(await screen.findByRole("button", { name: "Playlist Mix" }));
    const play = (await screen.findAllByRole("button", { name: "Play" })).find((b) => b.closest(".playlist-page"))!;
    await waitFor(() => expect((play as HTMLButtonElement).disabled).toBe(false));
    await act(async () => {
      fireEvent.click(play);
    });
    await waitFor(() => expect(calls("start_playback")).toHaveLength(1));
  });

  it("skips a song whose save cannot be resumed instead of stalling", async () => {
    const second = { ...SAVE, path: "C:/saves/second.json", filename: "second.json", song_id: "song-2" };
    answers({
      load_app_config: () => ({ ui_playlists: [{ ...PLAYLIST, songIds: [SONG_ID, "song-2"] }] }),
      list_saves: () => [SAVE, second],
      list_song_folders: () => [
        { song_id: SONG_ID, name: "Song", midi_path: "C:/music/song.mid", source: "midi" },
        { song_id: "song-2", name: "Two", midi_path: "C:/music/two.mid", source: "midi" },
      ],
      resume_from_save: () => {
        if (calls("resume_from_save").length === 1) throw "broken save";
        return RESUMED;
      },
    });
    render(<App />);
    fireEvent.click(await screen.findByRole("button", { name: "Playlist Mix" }));
    const play = (await screen.findAllByRole("button", { name: "Play" })).find((b) => b.closest(".playlist-page"))!;
    await waitFor(() => expect((play as HTMLButtonElement).disabled).toBe(false));
    await act(async () => {
      fireEvent.click(play);
    });
    await waitFor(() => expect(calls("resume_from_save")).toHaveLength(2));
    await waitFor(() => expect(calls("start_playback")).toHaveLength(1));
  });
});
