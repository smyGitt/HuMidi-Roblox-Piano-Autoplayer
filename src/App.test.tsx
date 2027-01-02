import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";
import { DotsThreeOutlineVerticalIcon } from "@phosphor-icons/react";
import { toBackendConfig } from "./lib/tauri";
import { DEFAULT_CONFIG } from "./pages/playback/types";

const FORWARD_COMMAND = "forward_key";

const tauriApi = vi.hoisted(() => ({
  invoke: vi.fn<(command: string, args?: Record<string, unknown>) => Promise<unknown>>(),
  listen: vi.fn(async () => () => {}),
  getVersion: vi.fn(async () => "0.0.0"),
  dialogOpen: vi.fn<() => Promise<string | null>>(),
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
vi.mock("@tauri-apps/plugin-dialog", () => ({ open: tauriApi.dialogOpen, save: vi.fn() }));
vi.mock("@tauri-apps/plugin-opener", () => ({ openUrl: vi.fn(), openPath: vi.fn() }));

function press(code: string) {
  window.dispatchEvent(new KeyboardEvent("keydown", { code, bubbles: true, cancelable: true }));
}

function release(code: string) {
  window.dispatchEvent(new KeyboardEvent("keyup", { code, bubbles: true, cancelable: true }));
}

function forwarded() {
  return tauriApi.invoke.mock.calls.filter(([command]) => command === FORWARD_COMMAND);
}

beforeEach(() => {
  (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {};
  tauriApi.dialogOpen.mockReset();
  tauriApi.invoke.mockReset().mockImplementation(async (command: string) => (command === "load_app_config" ? {} : undefined));
});

afterEach(() => {
  delete (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__;
});

describe("App key forwarding", () => {
  it("sends every key press and release in the window to the backend as hotkey input", async () => {
    render(<App />);
    await act(async () => {
      await Promise.resolve();
    });
    act(() => {
      press("KeyG");
      release("KeyG");
    });
    expect(forwarded()).toEqual([
      [FORWARD_COMMAND, { code: "KeyG", pressed: true }],
      [FORWARD_COMMAND, { code: "KeyG", pressed: false }],
    ]);
  });

  it("stops sending keys once the app is unmounted", async () => {
    const { unmount } = render(<App />);
    await act(async () => {
      await Promise.resolve();
    });
    unmount();
    act(() => {
      press("KeyG");
    });
    expect(forwarded()).toEqual([]);
  });
});

const SAVE_PATH = "C:/saves/first.json";
const MIDI_PATH = "C:/music/song.mid";
const SAVE_DIR_COMMAND = "get_save_dir";
const LIST_SAVES_COMMAND = "list_saves";
const LOAD_FOR_EDIT_COMMAND = "load_save_for_edit";
const COMPILE_NOTES_COMMAND = "compile_notes";
const COMPILE_PEDAL_COMMAND = "compile_pedal";
const PARSE_COMMAND = "parse_midi_structure";
const SAVED_TEMPO = 80;
const NOTE_COUNT = 12;
const PEDAL_FPS = 50;

const SUMMARY = {
  path: SAVE_PATH,
  filename: "first.json",
  song_name: "song.mid",
  created: "2026-10-01T10:00:00+00:00",
  last_accessed: "2026-10-01T10:00:00+00:00",
  track_count: 1,
  note_count: NOTE_COUNT,
  pedal_count: 3,
  tempo: 100,
  pedal_style: "ai",
  use_88_key_layout: false,
  humanization: [],
};

const PLAN = {
  midi_file: MIDI_PATH,
  settings: toBackendConfig({ ...DEFAULT_CONFIG, tempo: SAVED_TEMPO }, MIDI_PATH),
  tracks: [{ index: 1, role: "Right Hand", name: "Piano", note_count: NOTE_COUNT }],
  legacy_pedal_thresholds: false,
};

const PARSED = {
  tracks: [{ index: 1, name: "Piano", note_count: NOTE_COUNT, instrument_name: "Piano", is_drum: false }],
  initial_bpm: 120,
};

const TIMELINE = {
  final_notes: [],
  played_notes: [],
  total_dur: 10,
  tempo_events: [[0, 500_000]],
  time_signatures: [],
  measure_boundaries: [[0, 2]],
};

const PEDAL = { pedal_intervals: [[0, 1]], curve_on: [], curve_off: [], confidence: [], confidence_fps: PEDAL_FPS };

function answers(overrides: Record<string, () => unknown> = {}) {
  const table: Record<string, () => unknown> = {
    load_app_config: () => ({}),
    [SAVE_DIR_COMMAND]: () => "C:/saves",
    [LIST_SAVES_COMMAND]: () => [SUMMARY],
    get_song_thumbnails: () => ({}),
    list_song_folders: () => [],
    [LOAD_FOR_EDIT_COMMAND]: () => PLAN,
    [PARSE_COMMAND]: () => PARSED,
    [COMPILE_NOTES_COMMAND]: () => TIMELINE,
    [COMPILE_PEDAL_COMMAND]: () => PEDAL,
    ...overrides,
  };
  tauriApi.invoke.mockImplementation(async (command: string) => table[command]?.());
}

function invoked(command: string) {
  return tauriApi.invoke.mock.calls.filter(([name]) => name === command);
}

async function openPlayback() {
  fireEvent.click(await screen.findByRole("button", { name: "Browse library" }));
}

async function openSavedSong() {
  render(<App />);
  await openPlayback();
  fireEvent.click(await screen.findByRole("button", { name: /, 1 save$/ }));
  const row = (await screen.findByText("first")).closest(".save-track") as HTMLElement;
  fireEvent.click(within(row).getByRole("button", { name: "Save actions" }));
  return screen.findByRole("menuitem", { name: "Load and Edit" });
}

describe("App Load and Edit", () => {
  it("asks the backend to open the picked save for editing", async () => {
    answers();
    fireEvent.click(await openSavedSong());
    await waitFor(() => expect(invoked(LOAD_FOR_EDIT_COMMAND)).toEqual([[LOAD_FOR_EDIT_COMMAND, { filepath: SAVE_PATH }]]));
  });

  it("closes the Load Save window and compiles the saved tracks without asking which tracks to use", async () => {
    answers();
    fireEvent.click(await openSavedSong());
    await waitFor(() => expect(invoked(COMPILE_PEDAL_COMMAND)).toHaveLength(1));
    expect(screen.queryByText("Load Save")).toBeNull();
    expect(screen.queryByText("PARTS")).toBeNull();
    expect((invoked(COMPILE_NOTES_COMMAND)[0][1] as { selectedTracksInfo: unknown }).selectedTracksInfo).toEqual([
      [1, "Right Hand"],
    ]);
  });

  it("tells the user why a save cannot be opened and goes away with OK", async () => {
    const reason = "The MIDI file for this save was not found: C:/music/song.mid.";
    answers({
      [LOAD_FOR_EDIT_COMMAND]: () => {
        throw reason;
      },
    });
    fireEvent.click(await openSavedSong());
    expect(await screen.findByText("Cannot open for editing")).toBeTruthy();
    expect(screen.getByText(reason)).toBeTruthy();
    expect(screen.queryByText("Load Save")).toBeNull();
    fireEvent.click(screen.getByText("OK"));
    expect(screen.queryByText("Cannot open for editing")).toBeNull();
  });

  it("still asks which tracks to use when an ordinary MIDI file is opened", async () => {
    answers();
    tauriApi.dialogOpen.mockResolvedValue(MIDI_PATH);
    render(<App />);
    await openPlayback();
    fireEvent.click(await screen.findByRole("button", { name: "Song menu" }));
    fireEvent.click(await screen.findByRole("menuitem", { name: "Open file" }));
    expect(await screen.findByText("PARTS")).toBeTruthy();
    expect(invoked(LOAD_FOR_EDIT_COMMAND)).toHaveLength(0);
  });

  it("tells the user why playback could not start and goes away with OK", async () => {
    const reason = "HuMidi cannot send key presses because it has no access to /dev/uinput. Details: no display";
    answers({
      start_playback: () => {
        throw reason;
      },
    });
    fireEvent.click(await openSavedSong());
    await waitFor(() => expect(invoked(COMPILE_PEDAL_COMMAND)).toHaveLength(1));
    const play = screen.getByTitle("Play") as HTMLButtonElement;
    await waitFor(() => expect(play.disabled).toBe(false));
    fireEvent.click(play);
    expect(await screen.findByText("Cannot start playback")).toBeTruthy();
    expect(screen.getByText(reason)).toBeTruthy();
    fireEvent.click(screen.getByText("OK"));
    expect(screen.queryByText("Cannot start playback")).toBeNull();
  });

  it("shows the Accessibility notice at startup when permission is missing, and Dismiss hides it", async () => {
    answers({ check_accessibility_permission: () => "denied" });
    render(<App />);
    expect(await screen.findByText(/HuMidi needs Accessibility permission/)).toBeTruthy();
    expect(screen.getByText(/remove it with the - button, add it again with the \+ button/)).toBeTruthy();
    fireEvent.click(screen.getByText("Open System Settings"));
    await waitFor(() => expect(invoked("open_accessibility_settings")).toHaveLength(1));
    fireEvent.click(screen.getByText("Dismiss"));
    expect(screen.queryByText(/HuMidi needs Accessibility permission/)).toBeNull();
  });

  it("shows no Accessibility notice when permission is granted", async () => {
    answers({ check_accessibility_permission: () => "granted" });
    render(<App />);
    await waitFor(() => expect(invoked("check_accessibility_permission")).toHaveLength(1));
    expect(screen.queryByText(/HuMidi needs Accessibility permission/)).toBeNull();
  });

  it("explains how to enable Accessibility when macOS has not granted it, and starts nothing", async () => {
    answers({ check_accessibility_permission: () => "denied" });
    fireEvent.click(await openSavedSong());
    await waitFor(() => expect(invoked(COMPILE_PEDAL_COMMAND)).toHaveLength(1));
    const play = screen.getByTitle("Play") as HTMLButtonElement;
    await waitFor(() => expect(play.disabled).toBe(false));
    fireEvent.click(play);
    expect(await screen.findByText("Accessibility permission needed")).toBeTruthy();
    expect(invoked("start_playback")).toHaveLength(0);
    const settingsButtons = screen.getAllByText("Open System Settings");
    fireEvent.click(settingsButtons[settingsButtons.length - 1]);
    await waitFor(() => expect(invoked("open_accessibility_settings")).toHaveLength(1));
    fireEvent.click(screen.getByText("Close"));
    expect(screen.queryByText("Accessibility permission needed")).toBeNull();
  });
});

describe("App theme image", () => {
  const IMAGE = "data:image/png;base64,AAAA";
  const THEME_NAME = "Picture";

  function themeColors(image: string, imageScale = 1, imageX = 0, imageY = 0) {
    return {
      name: THEME_NAME,
      bg_primary: "#000000",
      bg_surface: "#111111",
      bg_input: "#222222",
      text_primary: "#ffffff",
      text_muted: "#aaaaaa",
      border: "#333333",
      accent: "#ff8800",
      accent_play: "#00ff00",
      accent_stop: "#ff0000",
      pedal_color: "#ffaa00",
      accent_loaded: "#ffff00",
      knob_color: "#ffffff",
      viz_note_left: "",
      viz_note_right: "",
      viz_note_other: "",
      viz_progress_line: "",
      viz_measure_line: "",
      viz_key_white: "",
      viz_key_black: "",
      viz_key_pressed: "",
      image,
      image_scale: imageScale,
      image_x: imageX,
      image_y: imageY,
      builtin: false,
    };
  }

  function answerWithTheme(image: string, imageScale = 1, imageX = 0, imageY = 0) {
    tauriApi.invoke.mockImplementation(async (command: string) => {
      if (command === "load_app_config") return {};
      if (command === "get_active_theme_name") return THEME_NAME;
      if (command === "get_custom_themes") return [themeColors(image, imageScale, imageX, imageY)];
      return undefined;
    });
  }

  it("shows the active theme's image in the transport bar", async () => {
    answerWithTheme(IMAGE);
    render(<App />);
    await waitFor(() => expect(document.querySelector(".transport-bar__image")?.getAttribute("src")).toBe(IMAGE));
  });

  it("scales and moves the image by the active theme's zoom and offsets", async () => {
    answerWithTheme(IMAGE, 6.7, -12, 7);
    render(<App />);
    await waitFor(() => expect(document.querySelector(".transport-bar__image")).not.toBeNull());
    const style = (document.querySelector(".transport-bar__image") as HTMLElement).style;
    expect([style.getPropertyValue("--image-zoom"), style.getPropertyValue("--image-x"), style.getPropertyValue("--image-y")]).toEqual([
      "6.7",
      "-12px",
      "7px",
    ]);
  });

  it("shows no image when the active theme has none", async () => {
    answerWithTheme("");
    render(<App />);
    await act(async () => {
      await Promise.resolve();
    });
    await waitFor(() => expect(document.documentElement.style.getPropertyValue("--accent")).toBe("#ff8800"));
    expect(document.querySelector(".transport-bar__image")).toBeNull();
  });
});

describe("App header", () => {
  it("has no hover frost layer and no blur, only the song image band when an image is set", async () => {
    answers();
    render(<App />);
    await openPlayback();
    await screen.findByRole("button", { name: "Song menu" });
    expect(document.querySelector(".header-frost")).toBeNull();
  });
});

describe("App home button", () => {
  it("leaves the settings page for Playback and clears the song search", async () => {
    render(<App />);
    await act(async () => {
      await Promise.resolve();
    });
    fireEvent.click(screen.getByRole("button", { name: "Menu" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Settings" }));
    expect(screen.getByRole("button", { name: "Display" })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Search songs"), { target: { value: "abc" } });
    fireEvent.click(screen.getByRole("button", { name: "Home" }));
    expect(screen.queryByRole("button", { name: "Display" })).not.toBeInTheDocument();
    expect(screen.getByLabelText("Search songs")).toHaveValue("");
  });
});

describe("App startup page", () => {
  it("opens on Home even when the saved config names another page or song", async () => {
    answers({ load_app_config: () => ({ ui_active_page: "playback", ui_selected_song: "song.mid" }) });
    render(<App />);
    expect(await screen.findByText("Recently played")).toBeInTheDocument();
    expect(document.querySelector(".song-page")).toBeNull();
  });

  it("saves neither the open page nor the picked song", async () => {
    answers();
    render(<App />);
    await openPlayback();
    fireEvent.click(await screen.findByRole("button", { name: /, 1 save$/ }));
    await act(async () => {
      await new Promise((r) => setTimeout(r, 400));
    });
    const keys = tauriApi.invoke.mock.calls
      .filter(([c]) => c === "save_app_config")
      .flatMap(([, a]) => Object.keys((a as { patch: Record<string, unknown> }).patch));
    expect(keys).not.toContain("ui_active_page");
    expect(keys).not.toContain("ui_selected_song");
  });
});

describe("App visualizer side panel", () => {
  async function renderApp(config: Record<string, unknown> = {}) {
    answers({ load_app_config: () => config });
    render(<App />);
    await openPlayback();
    fireEvent.click(await screen.findByRole("button", { name: /, 1 save$/ }));
    await screen.findByRole("button", { name: "Refresh saves" });
  }

  function panel() {
    return screen.queryByRole("complementary", { name: "Visualizer" });
  }

  it("is closed at first, with a Show visualizer button in the song header", async () => {
    await renderApp();
    expect(panel()).toBeNull();
    expect(screen.getByTitle("Show visualizer").closest(".file-header__buttons")).not.toBeNull();
    expect(document.querySelector(".transport-bar")?.querySelector("[title='Show visualizer']")).toBeNull();
  });

  it("opens a card to the right of the main content, and the page area stays on screen", async () => {
    await renderApp();
    fireEvent.click(screen.getByTitle("Show visualizer"));
    const side = panel() as HTMLElement;
    const pageArea = document.querySelector(".app-page-area") as HTMLElement;
    expect(pageArea.nextElementSibling).toBe(side);
    expect(side.parentElement).toBe(pageArea.parentElement);
    expect(document.querySelector(".song-page")).not.toBeNull();
  });

  it("has no title text, only the visualizer and a Close visualizer button", async () => {
    await renderApp();
    fireEvent.click(screen.getByTitle("Show visualizer"));
    const side = panel() as HTMLElement;
    expect(within(side).queryByText("Visualizer")).toBeNull();
    expect(side.querySelector(".visualizer-panel__title")).toBeNull();
    expect(within(side).getByRole("button", { name: "Close visualizer" })).toBeInTheDocument();
  });

  it("closes from the X button in the panel, and the header button goes back to Show visualizer", async () => {
    await renderApp();
    fireEvent.click(screen.getByTitle("Show visualizer"));
    fireEvent.click(within(panel() as HTMLElement).getByRole("button", { name: "Close visualizer" }));
    expect(panel()).toBeNull();
    expect(screen.getByTitle("Show visualizer")).toBeInTheDocument();
  });

  it("saves the closed state after closing with the X", async () => {
    await renderApp({ ui_visualizer_panel: true });
    await waitFor(() => expect(panel()).not.toBeNull());
    fireEvent.click(within(panel() as HTMLElement).getByRole("button", { name: "Close visualizer" }));
    await act(async () => {
      await new Promise((r) => setTimeout(r, 400));
    });
    const patches = tauriApi.invoke.mock.calls
      .filter(([c]) => c === "save_app_config")
      .map(([, a]) => (a as { patch: Record<string, unknown> }).patch);
    expect(patches).toContainEqual({ ui_visualizer_panel: false });
  });

  it("has a three-dot Visualizer options button in the panel that opens the settings dropdown", async () => {
    await renderApp();
    fireEvent.click(screen.getByTitle("Show visualizer"));
    const side = panel() as HTMLElement;
    const more = within(side).getByRole("button", { name: "Visualizer options" });
    expect(more.querySelector("svg")).not.toBeNull();
    fireEvent.click(more);
    expect(within(side).getByRole("group", { name: "Visualizer settings" })).toBeInTheDocument();
    expect(panel()).not.toBeNull();
  });

  it("draws the filled vertical Dots Three Outline icon", async () => {
    await renderApp();
    fireEvent.click(screen.getByTitle("Show visualizer"));
    const more = within(panel() as HTMLElement).getByRole("button", { name: "Visualizer options" });
    const paths = (html: string) => [...html.matchAll(/ d="([^"]+)"/g)].map((m) => m[1]);
    const expected = render(<DotsThreeOutlineVerticalIcon weight="fill" />);
    const expectedPaths = paths(expected.container.innerHTML);
    expected.unmount();
    expect(paths(more.innerHTML)).toEqual(expectedPaths);
  });

  it("hosts the visualizer inside the panel", async () => {
    await renderApp();
    fireEvent.click(screen.getByTitle("Show visualizer"));
    expect((panel() as HTMLElement).querySelector(".visualizer-tab")).not.toBeNull();
  });

  it("closes when the same button is pressed again", async () => {
    await renderApp();
    fireEvent.click(screen.getByTitle("Show visualizer"));
    fireEvent.click(screen.getByTitle("Hide visualizer"));
    expect(panel()).toBeNull();
    expect(screen.getByTitle("Show visualizer")).toBeInTheDocument();
  });

  it("starts open when the saved config says so", async () => {
    await renderApp({ ui_visualizer_panel: true });
    await waitFor(() => expect(panel()).not.toBeNull());
    expect(screen.getByTitle("Hide visualizer")).toBeInTheDocument();
  });

  it("saves the open state under ui_visualizer_panel", async () => {
    await renderApp();
    fireEvent.click(screen.getByTitle("Show visualizer"));
    await act(async () => {
      await new Promise((r) => setTimeout(r, 400));
    });
    const patches = tauriApi.invoke.mock.calls
      .filter(([c]) => c === "save_app_config")
      .map(([, a]) => (a as { patch: Record<string, unknown> }).patch);
    expect(patches).toContainEqual({ ui_visualizer_panel: true });
  });
});

describe("App visualizer extend modes", () => {
  async function renderPanel(config: Record<string, unknown> = {}) {
    answers({ load_app_config: () => ({ ui_visualizer_panel: true, ...config }) });
    render(<App />);
    await screen.findByText("Recently played");
    await waitFor(() => expect(screen.queryByRole("complementary", { name: "Visualizer" })).not.toBeNull());
    return screen.getByRole("complementary", { name: "Visualizer" });
  }

  const body = () => document.querySelector(".app-body") as HTMLElement;

  function savedPatches() {
    return tauriApi.invoke.mock.calls
      .filter(([c]) => c === "save_app_config")
      .map(([, a]) => (a as { patch: Record<string, unknown> }).patch);
  }

  const openMenu = (side: HTMLElement) => fireEvent.click(within(side).getByRole("button", { name: "Visualizer options" }));

  it("has an icon-only extend button in the panel and starts at the original size", async () => {
    const side = await renderPanel();
    expect(within(side).getByRole("button", { name: "Extend visualizer left" })).toBeInTheDocument();
    expect(body().classList.contains("app-body--visualizer-extended")).toBe(false);
  });

  it("toggles between extended over the main window and the original size with the one button", async () => {
    const side = await renderPanel();
    fireEvent.click(within(side).getByRole("button", { name: "Extend visualizer left" }));
    expect(body().classList.contains("app-body--visualizer-extended")).toBe(true);
    fireEvent.click(within(side).getByRole("button", { name: "Retract visualizer" }));
    expect(body().classList.contains("app-body--visualizer-extended")).toBe(false);
    expect(within(side).getByRole("button", { name: "Extend visualizer left" })).toBeInTheDocument();
  });

  it("restores a saved extended state, and saves changes", async () => {
    const side = await renderPanel({ ui_visualizer_extended: true });
    await waitFor(() => expect(body().classList.contains("app-body--visualizer-extended")).toBe(true));
    fireEvent.click(within(side).getByRole("button", { name: "Retract visualizer" }));
    await act(async () => {
      await new Promise((r) => setTimeout(r, 400));
    });
    expect(savedPatches()).toContainEqual({ ui_visualizer_extended: false });
  });

  it("turns AUTO on from the three-dot menu: toggle pressed, extend button unchanged, retracted while nothing plays, mode saved", async () => {
    const side = await renderPanel({ ui_visualizer_extended: true });
    openMenu(side);
    fireEvent.click(within(side).getByRole("button", { name: "Auto extend" }));
    expect(within(side).getByRole("button", { name: "Auto extend" }).getAttribute("aria-pressed")).toBe("true");
    expect(side.querySelector(".auto-badge")).toBeNull();
    expect(side.querySelectorAll(".visualizer-extend svg")).toHaveLength(1);
    expect(body().classList.contains("app-body--visualizer-extended")).toBe(false);
    await act(async () => {
      await new Promise((r) => setTimeout(r, 400));
    });
    expect(savedPatches()).toContainEqual({ ui_visualizer_extend_mode: "auto" });
  });

  it("leaves AUTO when the extend button is pressed by hand", async () => {
    const side = await renderPanel({ ui_visualizer_extend_mode: "auto" });
    fireEvent.click(within(side).getByRole("button", { name: "Extend visualizer left" }));
    expect(side.querySelector(".auto-badge")).toBeNull();
    expect(body().classList.contains("app-body--visualizer-extended")).toBe(true);
  });

  it("is not extended when the panel is closed", async () => {
    answers({ load_app_config: () => ({ ui_visualizer_extended: true }) });
    render(<App />);
    await screen.findByText("Recently played");
    expect(body().classList.contains("app-body--visualizer-extended")).toBe(false);
  });
});

describe("App visualizer panel and the sidebar", () => {
  const REQUIRED = 992;
  const offsetWidthOriginal = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetWidth");
  const innerWidthOriginal = Object.getOwnPropertyDescriptor(window, "innerWidth");

  function setWindowWidth(width: number) {
    Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: width });
  }

  beforeEach(() => {
    Object.defineProperty(HTMLElement.prototype, "offsetWidth", {
      configurable: true,
      get() {
        return (this as HTMLElement).hasAttribute("data-layout-probe") ? REQUIRED : 0;
      },
    });
  });

  afterEach(() => {
    if (offsetWidthOriginal) Object.defineProperty(HTMLElement.prototype, "offsetWidth", offsetWidthOriginal);
    if (innerWidthOriginal) Object.defineProperty(window, "innerWidth", innerWidthOriginal);
  });

  async function renderOpenPanel(config: Record<string, unknown>) {
    answers({ load_app_config: () => ({ ui_visualizer_panel: true, ...config }) });
    render(<App />);
    await screen.findByText("Recently played");
    await waitFor(() => expect(screen.queryByRole("complementary", { name: "Visualizer" })).not.toBeNull());
  }

  function panelOpen() {
    return screen.queryByRole("complementary", { name: "Visualizer" }) !== null;
  }

  function savedPanelStates() {
    return tauriApi.invoke.mock.calls
      .filter(([c]) => c === "save_app_config")
      .map(([, a]) => (a as { patch: Record<string, unknown> }).patch)
      .filter((patch) => "ui_visualizer_panel" in patch)
      .map((patch) => patch.ui_visualizer_panel);
  }

  async function settle() {
    await act(async () => {
      await new Promise((r) => setTimeout(r, 400));
    });
  }

  it("closes the panel when the sidebar is expanded in a window too narrow for both", async () => {
    setWindowWidth(REQUIRED - 1);
    await renderOpenPanel({ ui_sidebar_collapsed: true });
    fireEvent.click(screen.getByRole("button", { name: "Expand sidebar" }));
    expect(panelOpen()).toBe(false);
    await settle();
    expect(savedPanelStates()).toContain(false);
  });

  it("does not close the panel when the window is wide enough for both", async () => {
    setWindowWidth(REQUIRED);
    await renderOpenPanel({ ui_sidebar_collapsed: true });
    fireEvent.click(screen.getByRole("button", { name: "Expand sidebar" }));
    expect(panelOpen()).toBe(true);
    await settle();
    expect(savedPanelStates()).not.toContain(false);
  });

  it("leaves the panel alone when the sidebar is collapsed in a narrow window", async () => {
    setWindowWidth(REQUIRED - 1);
    await renderOpenPanel({ ui_sidebar_collapsed: false });
    fireEvent.click(screen.getByRole("button", { name: "Collapse sidebar" }));
    expect(panelOpen()).toBe(true);
  });

  it("does not reopen the panel when the sidebar collapses again", async () => {
    setWindowWidth(REQUIRED - 1);
    await renderOpenPanel({ ui_sidebar_collapsed: true });
    fireEvent.click(screen.getByRole("button", { name: "Expand sidebar" }));
    fireEvent.click(screen.getByRole("button", { name: "Collapse sidebar" }));
    expect(panelOpen()).toBe(false);
  });

  it("does nothing to a panel that is already closed", async () => {
    setWindowWidth(REQUIRED - 1);
    answers({ load_app_config: () => ({ ui_sidebar_collapsed: true }) });
    render(<App />);
    await screen.findByText("Recently played");
    fireEvent.click(screen.getByRole("button", { name: "Expand sidebar" }));
    await settle();
    expect(panelOpen()).toBe(false);
    expect(savedPanelStates()).toEqual([]);
  });
});
