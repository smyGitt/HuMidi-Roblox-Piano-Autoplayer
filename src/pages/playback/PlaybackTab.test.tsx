import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppSettingsProvider } from "../../state/AppSettingsContext";
import { PlaybackConfigProvider } from "../../state/PlaybackConfigContext";
import { LogProvider } from "../../state/LogContext";
import { PlaybackTab } from "./PlaybackTab";
import { usePlaybackConfig } from "../../state/PlaybackConfigContext";
import { presetSettings } from "./humanizePresets";

const tauriMocks = vi.hoisted(() => ({
  isTauri: vi.fn(() => true),
  onEvent: vi.fn(() => Promise.resolve(() => {})),
  loadAppConfig: vi.fn<() => Promise<Record<string, unknown>>>(() => Promise.resolve({})),
  saveAppConfig: vi.fn(() => Promise.resolve()),
  getSaveDir: vi.fn<() => Promise<string>>(() => Promise.resolve("C:\\saves")),
  listSaves: vi.fn<(dir: string) => Promise<unknown[]>>(() => Promise.resolve([])),
  renameSave: vi.fn(),
  deleteSave: vi.fn(),
}));
vi.mock("../../lib/tauri", async () => {
  const actual = await vi.importActual<typeof import("../../lib/tauri")>("../../lib/tauri");
  return { ...actual, ...tauriMocks };
});

const engine = vi.hoisted(() => ({
  fileName: "song.mid",
  parts: [] as unknown[],
  tracks: [] as unknown[],
  pedalIntervals: [] as unknown[],
  saveCount: 0,
  originalBpm: 120,
  hasCompiledPedal: false,
  hasCompiledNotes: false,
  isGeneratingPedal: false,
  aiStats: null,
  aiCurves: null,
  defaultAiCurves: null,
  generatePedal: vi.fn(),
  resumeSave: vi.fn(),
  loadSaveForEditing: vi.fn(),
  loadSaveWithCurrentSettings: vi.fn(),
  loadFile: vi.fn(),
  openFileBrowser: vi.fn(),
}));
vi.mock("../../state/PlaybackEngineContext", () => ({ usePlaybackEngine: () => engine }));

function saveSummary(name: string, songName: string, tempo = 100) {
  return {
    path: `C:\\saves\\${name}.json`,
    filename: `${name}.json`,
    song_name: songName,
    created: "2026-09-24T10:00:00",
    last_accessed: "2026-09-24T10:00:00",
    tempo,
    pedal_style: "ai",
    use_88_key_layout: false,
    humanization: [],
  };
}

function tree() {
  return (
    <LogProvider>
      <AppSettingsProvider>
        <PlaybackConfigProvider>
          <PlaybackTab onEditTrackSelection={() => {}} />
        </PlaybackConfigProvider>
      </AppSettingsProvider>
    </LogProvider>
  );
}

beforeEach(() => {
  engine.saveCount = 0;
  tauriMocks.isTauri.mockReturnValue(true);
  tauriMocks.loadAppConfig.mockReset().mockResolvedValue({});
  tauriMocks.getSaveDir.mockReset().mockResolvedValue("C:\\saves");
  tauriMocks.listSaves.mockReset().mockResolvedValue([]);
});

describe("PlaybackTab saved songs list", () => {
  it("loads the saves once on mount and does not refresh again until a save finishes", async () => {
    render(tree());
    await waitFor(() => expect(tauriMocks.listSaves).toHaveBeenCalledTimes(1));
  });

  it("refreshes the saves list after a save completes", async () => {
    const { rerender } = render(tree());
    await waitFor(() => expect(tauriMocks.listSaves).toHaveBeenCalledTimes(1));

    engine.saveCount = 1;
    rerender(tree());
    await waitFor(() => expect(tauriMocks.listSaves).toHaveBeenCalledTimes(2));

    engine.saveCount = 2;
    rerender(tree());
    await waitFor(() => expect(tauriMocks.listSaves).toHaveBeenCalledTimes(3));
  });

  it("shows a newly saved song in the list after the refresh", async () => {
    const { rerender, findByText } = render(tree());
    await waitFor(() => expect(tauriMocks.listSaves).toHaveBeenCalledTimes(1));

    tauriMocks.listSaves.mockResolvedValue([saveSummary("fresh", "song.mid")]);
    engine.saveCount = 1;
    rerender(tree());
    expect(await findByText("fresh")).toBeTruthy();
  });
});

describe("PlaybackTab max visible saves", () => {
  it("shows only the first N saves in the card and all of them in the Load Save dialog", async () => {
    tauriMocks.loadAppConfig.mockResolvedValue({ max_visible_saves: 2 });
    tauriMocks.listSaves.mockResolvedValue([
      saveSummary("one", "a.mid"),
      saveSummary("two", "a.mid"),
      saveSummary("three", "a.mid"),
    ]);
    render(tree());
    await waitFor(() => expect(document.querySelectorAll(".saved-songs-card .save-card").length).toBe(2));
    expect(screen.queryByText("three")).toBeNull();

    fireEvent.click(screen.getByTitle("All saves"));
    await waitFor(() => expect(document.querySelectorAll(".load-save-dialog__group .btn--item").length).toBe(3));
  });

  it("shows every save when there are fewer than the limit", async () => {
    tauriMocks.listSaves.mockResolvedValue([saveSummary("one", "a.mid"), saveSummary("two", "a.mid")]);
    render(tree());
    await waitFor(() => expect(document.querySelectorAll(".saved-songs-card .save-card").length).toBe(2));
  });
});

describe("PlaybackTab opening the Load Save dialog", () => {
  it("clicking a save card opens the dialog with that save selected and its details showing", async () => {
    tauriMocks.listSaves.mockResolvedValue([
      saveSummary("first", "a.mid", 90),
      saveSummary("second", "b.mid", 130),
    ]);
    render(tree());
    await waitFor(() => expect(document.querySelectorAll(".saved-songs-card .save-card").length).toBe(2));

    fireEvent.click(screen.getByText("second"));

    await waitFor(() => expect(document.querySelector(".load-save-dialog__details-title")?.textContent).toBe("b.mid"));
    const active = document.querySelector(".load-save-dialog__group .btn--active");
    expect(active?.textContent).toBe("second");
    expect(screen.getByText("130%")).toBeTruthy();
    expect(screen.queryByText("Select a save to see its details.")).toBeNull();
  });

  it("the All saves button opens the dialog with nothing selected", async () => {
    tauriMocks.listSaves.mockResolvedValue([saveSummary("first", "a.mid")]);
    render(tree());
    await waitFor(() => expect(document.querySelectorAll(".saved-songs-card .save-card").length).toBe(1));

    fireEvent.click(screen.getByTitle("All saves"));

    await waitFor(() => expect(screen.getByText("Select a save to see its details.")).toBeTruthy());
    expect(document.querySelector(".load-save-dialog__group .btn--active")).toBeNull();
  });

  it("reopening from All saves after a card click does not keep the earlier selection", async () => {
    tauriMocks.listSaves.mockResolvedValue([saveSummary("first", "a.mid")]);
    render(tree());
    await waitFor(() => expect(document.querySelectorAll(".saved-songs-card .save-card").length).toBe(1));

    fireEvent.click(screen.getByText("first"));
    await waitFor(() => expect(document.querySelector(".load-save-dialog__group .btn--active")).not.toBeNull());
    fireEvent.click(screen.getByText("Cancel"));
    await waitFor(() => expect(document.querySelector(".load-save-dialog")).toBeNull());

    fireEvent.click(screen.getByTitle("All saves"));
    await waitFor(() => expect(screen.getByText("Select a save to see its details.")).toBeTruthy());
  });
});

function TempoProbe() {
  const { config } = usePlaybackConfig();
  return <span data-testid="tempo">{config.tempo}</span>;
}

function treeWithProbe() {
  return (
    <LogProvider>
      <AppSettingsProvider>
        <PlaybackConfigProvider>
          <TempoProbe />
          <PlaybackTab onEditTrackSelection={() => {}} />
        </PlaybackConfigProvider>
      </AppSettingsProvider>
    </LogProvider>
  );
}

describe("PlaybackTab loading a save with and without the global settings option", () => {
  const SAVED_TEMPO = 90;
  const START_TEMPO = 100;
  const SAVE_PATH = `C:${"\\"}saves${"\\"}first.json`;

  async function openSave() {
    tauriMocks.listSaves.mockResolvedValue([saveSummary("first", "a.mid", SAVED_TEMPO)]);
    render(treeWithProbe());
    await waitFor(() => expect(document.querySelectorAll(".saved-songs-card .save-card").length).toBe(1));
    fireEvent.click(screen.getByText("first"));
    await waitFor(() => expect(document.querySelector(".load-save-dialog__details-title")).not.toBeNull());
  }

  beforeEach(() => {
    engine.resumeSave.mockReset();
    engine.loadSaveForEditing.mockReset();
    engine.loadSaveWithCurrentSettings.mockReset();
  });

  it("with the option off, Load plays the save as saved and takes its tempo", async () => {
    await openSave();
    fireEvent.click(screen.getByRole("button", { name: "Load" }));
    expect(engine.resumeSave).toHaveBeenCalledWith(SAVE_PATH, "first");
    expect(engine.loadSaveWithCurrentSettings).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.getByTestId("tempo").textContent).toBe(String(SAVED_TEMPO)));
  });

  it("with the option on, Load reopens the save with the current settings and keeps the current tempo", async () => {
    tauriMocks.loadAppConfig.mockResolvedValue({ use_global_settings: true });
    await openSave();
    fireEvent.click(screen.getByRole("button", { name: "Load" }));
    await waitFor(() =>
      expect(engine.loadSaveWithCurrentSettings).toHaveBeenCalledWith(SAVE_PATH, "first"),
    );
    expect(engine.resumeSave).not.toHaveBeenCalled();
    expect(screen.getByTestId("tempo").textContent).toBe(String(START_TEMPO));
  });

  it("with the option on, Load and Edit still opens the save with its own settings", async () => {
    tauriMocks.loadAppConfig.mockResolvedValue({ use_global_settings: true });
    await openSave();
    fireEvent.click(screen.getByRole("button", { name: "Load and Edit" }));
    expect(engine.loadSaveForEditing).toHaveBeenCalledWith(SAVE_PATH, "first");
    expect(engine.loadSaveWithCurrentSettings).not.toHaveBeenCalled();
  });

  it("closes the dialog after loading", async () => {
    tauriMocks.loadAppConfig.mockResolvedValue({ use_global_settings: true });
    await openSave();
    fireEvent.click(screen.getByRole("button", { name: "Load" }));
    await waitFor(() => expect(document.querySelector(".load-save-dialog")).toBeNull());
  });
});

describe("PlaybackTab humanize explanations", () => {
  const EXPLANATIONS = [
    "turn all the human touches on or off at once",
    "each hand gets its own slightly different timing",
    "notes in a chord start just a hair apart, like a real hand",
    "notes start a little early or late, like a real player",
    "some notes get held a bit longer or shorter",
    "the speed drifts a little faster and slower as the song goes",
    "makes the speed changes go the opposite way",
    "your hands slowly slip out of sync with each other",
    "once in a while a note gets missed or played wrong",
  ];

  it("shows every explanation behind an info icon, none as a line of text", async () => {
    render(tree());
    fireEvent.click(screen.getByText("Humanize"));
    await waitFor(() => expect(document.querySelector(".playback-tab__humanize-page")).not.toBeNull());
    const page = document.querySelector(".playback-tab__humanize-page") as HTMLElement;
    for (const text of EXPLANATIONS) expect(screen.queryByText(text)).toBeNull();
    const tips = [...page.querySelectorAll(".info-tip")] as HTMLElement[];
    expect(tips).toHaveLength(EXPLANATIONS.length);
    const shown: (string | null)[] = [];
    for (const tip of tips) {
      fireEvent.mouseEnter(tip);
      shown.push(screen.getByRole("tooltip").textContent);
      fireEvent.mouseLeave(tip);
    }
    expect(shown).toEqual(EXPLANATIONS);
    expect(page.querySelector(".check-pair__desc")).toBeNull();
    expect(page.querySelector(".toggle-switch__description")).toBeNull();
  });

  it("puts the Invert Sway icon right after its checkbox label, in its own row", async () => {
    render(tree());
    fireEvent.click(screen.getByText("Humanize"));
    await waitFor(() => expect(screen.getByText("Invert Sway")).toBeTruthy());
    const label = screen.getByText("Invert Sway").closest("label") as HTMLElement;
    expect(label.parentElement?.className).toBe("control-row hum-row__indent");
    expect(label.nextElementSibling?.className).toBe("info-tip");
  });
});

describe("PlaybackTab generate pedal events button follows the pedal style", () => {
  async function openPlaybackPage() {
    render(tree());
    fireEvent.click(screen.getByText("Playback"));
    await waitFor(() => expect(screen.getByText("Generate pedal events")).toBeTruthy());
  }

  function generateButton(): HTMLButtonElement {
    return screen.getByText("Generate pedal events") as HTMLButtonElement;
  }

  function chooseStyle(label: string) {
    const select = screen.getByText("Pedal Style").closest(".control-row")!.querySelector("select") as HTMLSelectElement;
    fireEvent.change(select, { target: { value: label } });
  }

  it("is enabled for the default style once the notes are compiled", async () => {
    engine.hasCompiledNotes = true;
    await openPlaybackPage();
    expect(generateButton().disabled).toBe(false);
  });

  it("is disabled when the pedal style is None", async () => {
    engine.hasCompiledNotes = true;
    await openPlaybackPage();
    chooseStyle("None");
    await waitFor(() => expect(generateButton().disabled).toBe(true));
  });

  it("is enabled again as soon as the style is anything but None", async () => {
    engine.hasCompiledNotes = true;
    await openPlaybackPage();
    chooseStyle("None");
    await waitFor(() => expect(generateButton().disabled).toBe(true));
    for (const label of ["PedalAI", "Adaptive", "Rhythmic", "Harmonic"]) {
      chooseStyle(label);
      await waitFor(() => expect(generateButton().disabled).toBe(false));
    }
  });

  it("stays disabled without compiled notes whatever the style", async () => {
    engine.hasCompiledNotes = false;
    await openPlaybackPage();
    expect(generateButton().disabled).toBe(true);
    chooseStyle("Rhythmic");
    await waitFor(() => expect(generateButton().disabled).toBe(true));
  });
});

describe("PlaybackTab humanize card reset buttons", () => {
  async function openHumanize() {
    render(tree());
    fireEvent.click(screen.getByText("Humanize"));
    await waitFor(() => expect(screen.getByRole("switch", { name: "Vary Timing" })).toBeTruthy());
  }

  function switchNamed(name: string): HTMLElement {
    return screen.getByRole("switch", { name });
  }

  function cardReset(title: string): HTMLElement {
    const row = screen.getByText(title).closest(".card__title-row") as HTMLElement;
    return row.querySelector("button[title='Reset']") as HTMLElement;
  }

  it("gives Timing & Feel and Hands & Imperfection a Reset button in the title row", async () => {
    await openHumanize();
    expect(cardReset("TIMING & FEEL")).not.toBeNull();
    expect(cardReset("HANDS & IMPERFECTION")).not.toBeNull();
  });

  it("Timing & Feel reset turns its switches off and restores its sliders", async () => {
    await openHumanize();
    fireEvent.click(switchNamed("Vary Timing"));
    fireEvent.click(switchNamed("Tempo Sway"));
    await waitFor(() => expect(switchNamed("Vary Timing").getAttribute("aria-checked")).toBe("true"));
    const spinbox = document.querySelectorAll(".slider-spinbox__spinbox")[0] as HTMLInputElement;
    fireEvent.change(spinbox, { target: { value: "0.08" } });
    await waitFor(() => expect(spinbox.value).toBe("0.08"));
    fireEvent.click(cardReset("TIMING & FEEL"));
    await waitFor(() => expect(switchNamed("Vary Timing").getAttribute("aria-checked")).toBe("false"));
    expect(switchNamed("Tempo Sway").getAttribute("aria-checked")).toBe("false");
    expect(spinbox.value).toBe("0.01");
  });

  it("Timing & Feel reset also clears Invert Sway", async () => {
    await openHumanize();
    fireEvent.click(switchNamed("Tempo Sway"));
    const invert = screen.getByText("Invert Sway").closest("label")!.querySelector("input") as HTMLInputElement;
    await waitFor(() => expect(invert.disabled).toBe(false));
    fireEvent.click(invert);
    await waitFor(() => expect(invert.checked).toBe(true));
    fireEvent.click(cardReset("TIMING & FEEL"));
    await waitFor(() => expect(invert.checked).toBe(false));
  });

  it("Hands & Imperfection reset turns its switches off and restores its sliders", async () => {
    await openHumanize();
    fireEvent.click(switchNamed("Hand Drift"));
    fireEvent.click(switchNamed("Mistake Chance"));
    await waitFor(() => expect(switchNamed("Hand Drift").getAttribute("aria-checked")).toBe("true"));
    fireEvent.click(cardReset("HANDS & IMPERFECTION"));
    await waitFor(() => expect(switchNamed("Hand Drift").getAttribute("aria-checked")).toBe("false"));
    expect(switchNamed("Mistake Chance").getAttribute("aria-checked")).toBe("false");
  });

  it("each reset leaves the other card's settings alone", async () => {
    await openHumanize();
    fireEvent.click(switchNamed("Vary Timing"));
    fireEvent.click(switchNamed("Hand Drift"));
    await waitFor(() => expect(switchNamed("Hand Drift").getAttribute("aria-checked")).toBe("true"));
    fireEvent.click(cardReset("TIMING & FEEL"));
    await waitFor(() => expect(switchNamed("Vary Timing").getAttribute("aria-checked")).toBe("false"));
    expect(switchNamed("Hand Drift").getAttribute("aria-checked")).toBe("true");
    fireEvent.click(switchNamed("Vary Timing"));
    fireEvent.click(cardReset("HANDS & IMPERFECTION"));
    await waitFor(() => expect(switchNamed("Hand Drift").getAttribute("aria-checked")).toBe("false"));
    expect(switchNamed("Vary Timing").getAttribute("aria-checked")).toBe("true");
  });
});

describe("PlaybackTab humanize presets", () => {
  async function openHumanize() {
    render(tree());
    fireEvent.click(screen.getByText("Humanize"));
    await waitFor(() => expect(screen.getByRole("switch", { name: "Vary Timing" })).toBeTruthy());
  }

  function switchNamed(name: string): HTMLElement {
    return screen.getByRole("switch", { name });
  }

  function isOn(name: string): boolean {
    return switchNamed(name).getAttribute("aria-checked") === "true";
  }

  function pressedPreset(): string[] {
    const row = document.querySelector(".preset-row") as HTMLElement;
    return [...row.querySelectorAll("button[aria-pressed='true']")].map((b) => b.textContent ?? "");
  }

  function createPreset(name: string) {
    fireEvent.click(screen.getByRole("button", { name: "New preset" }));
    fireEvent.change(screen.getByRole("textbox"), { target: { value: name } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
  }

  it("puts a PRESETS card above the three humanize cards, none nested inside another card", async () => {
    await openHumanize();
    const titles = [...document.querySelectorAll(".playback-tab__humanize-page .card__title")].map((t) => t.textContent);
    expect(titles).toEqual(["PRESETS", "GENERAL SETTINGS", "TIMING & FEEL", "HANDS & IMPERFECTION"]);
    expect(document.querySelectorAll(".playback-tab__humanize-page .card .card")).toHaveLength(0);
  });

  it("starts on Off with every switch off", async () => {
    await openHumanize();
    expect(pressedPreset()).toEqual(["Off"]);
    for (const name of ["Vary Timing", "Vary Articulation", "Tempo Sway", "Hand Drift", "Mistake Chance"]) {
      expect(isOn(name)).toBe(false);
    }
  });

  it("a preset turns on the switches it uses and Off turns them all off again", async () => {
    await openHumanize();
    fireEvent.click(screen.getByRole("button", { name: "Average" }));
    await waitFor(() => expect(isOn("Vary Timing")).toBe(true));
    for (const name of ["Vary Articulation", "Tempo Sway", "Hand Drift", "Mistake Chance"]) {
      expect(isOn(name)).toBe(true);
    }
    expect(pressedPreset()).toEqual(["Average"]);
    fireEvent.click(screen.getByRole("button", { name: "Off" }));
    await waitFor(() => expect(isOn("Vary Timing")).toBe(false));
    expect(isOn("Mistake Chance")).toBe(false);
    expect(pressedPreset()).toEqual(["Off"]);
  });

  it("Pro leaves mistakes off", async () => {
    await openHumanize();
    fireEvent.click(screen.getByRole("button", { name: "Pro" }));
    await waitFor(() => expect(isOn("Vary Timing")).toBe(true));
    expect(isOn("Mistake Chance")).toBe(false);
  });

  it("changing one setting after a preset switches to Custom", async () => {
    await openHumanize();
    fireEvent.click(screen.getByRole("button", { name: "Noob" }));
    await waitFor(() => expect(pressedPreset()).toEqual(["Noob"]));
    fireEvent.click(switchNamed("Hand Drift"));
    await waitFor(() => expect(pressedPreset()).toEqual(["Custom"]));
  });

  it("a config saved by an older version with humanization on opens as Custom", async () => {
    tauriMocks.loadAppConfig.mockResolvedValue({ enable_vary_timing: true, value_timing_variance: 0.037 });
    await openHumanize();
    await waitFor(() => expect(pressedPreset()).toEqual(["Custom"]));
    expect(isOn("Vary Timing")).toBe(true);
  });

  it("a config saved by an older version with nothing on opens as Off", async () => {
    tauriMocks.loadAppConfig.mockResolvedValue({ enable_vary_timing: false, tempo: 120 });
    await openHumanize();
    expect(pressedPreset()).toEqual(["Off"]);
  });

  it("New preset saves the current settings under the typed name and selects it", async () => {
    await openHumanize();
    fireEvent.click(switchNamed("Vary Timing"));
    await waitFor(() => expect(pressedPreset()).toEqual(["Custom"]));
    createPreset("Mine");
    await waitFor(() => expect(pressedPreset()).toEqual(["Mine"]));
    expect(screen.queryByText("New preset", { selector: ".modal__title" })).toBeNull();
    await waitFor(() =>
      expect(tauriMocks.saveAppConfig).toHaveBeenCalledWith(
        expect.objectContaining({
          humanize_user_presets: [expect.objectContaining({ name: "Mine" })],
        }),
      ),
    );
  });

  it("selecting a user preset applies its settings", async () => {
    await openHumanize();
    fireEvent.click(switchNamed("Vary Timing"));
    createPreset("Mine");
    await waitFor(() => expect(pressedPreset()).toEqual(["Mine"]));
    fireEvent.click(screen.getByRole("button", { name: "Off" }));
    await waitFor(() => expect(isOn("Vary Timing")).toBe(false));
    fireEvent.click(screen.getByRole("button", { name: "Mine" }));
    await waitFor(() => expect(isOn("Vary Timing")).toBe(true));
    expect(isOn("Hand Drift")).toBe(false);
  });

  it("a refused name keeps the dialog open and adds nothing", async () => {
    await openHumanize();
    createPreset("Pro");
    expect(screen.getByText("That name is already used.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Delete Pro" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("user presets saved earlier are listed after a restart", async () => {
    tauriMocks.loadAppConfig.mockResolvedValue({
      humanize_user_presets: [{ name: "Saved", settings: presetSettings("Pro") }],
    });
    await openHumanize();
    await waitFor(() => expect(screen.getByRole("button", { name: "Saved" })).toBeTruthy());
  });

  it("deleting a user preset removes it and keeps the current settings", async () => {
    await openHumanize();
    fireEvent.click(switchNamed("Vary Timing"));
    createPreset("Mine");
    await waitFor(() => expect(pressedPreset()).toEqual(["Mine"]));
    fireEvent.click(screen.getByRole("button", { name: "Delete Mine" }));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Mine" })).toBeNull());
    expect(isOn("Vary Timing")).toBe(true);
    expect(pressedPreset()).toEqual(["Custom"]);
  });

  it("the Mistake Chance slider stops at 5 percent", async () => {
    await openHumanize();
    const row = screen.getByText("Mistake Chance").closest(".hum-row") as HTMLElement;
    const spinbox = row.querySelector(".slider-spinbox__spinbox") as HTMLInputElement;
    expect(spinbox.max).toBe("5");
  });
});
