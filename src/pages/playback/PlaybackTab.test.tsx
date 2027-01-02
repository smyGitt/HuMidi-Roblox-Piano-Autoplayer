import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useState, type ReactNode } from "react";
import { DrawerToggles } from "../../components/Drawer";
import { DrawerProvider } from "../../state/DrawerContext";
import { toggleDrawer, type DrawerStack } from "../../lib/drawerStack";
import { useLoadFlow } from "../../lib/useLoadFlow";
import type { TrackRow } from "../../lib/partSelection";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppSettingsProvider } from "../../state/AppSettingsContext";
import { PlaybackConfigProvider } from "../../state/PlaybackConfigContext";
import { LogProvider } from "../../state/LogContext";
import { PlaybackTab } from "./PlaybackTab";
import { usePlaybackConfig } from "../../state/PlaybackConfigContext";

const tauriMocks = vi.hoisted(() => ({
  isTauri: vi.fn(() => true),
  onEvent: vi.fn(() => Promise.resolve(() => {})),
  loadAppConfig: vi.fn<() => Promise<Record<string, unknown>>>(() => Promise.resolve({})),
  saveAppConfig: vi.fn(() => Promise.resolve()),
  getSaveDir: vi.fn<() => Promise<string>>(() => Promise.resolve("C:\\saves")),
  listSaves: vi.fn<(dir: string) => Promise<unknown[]>>(() => Promise.resolve([])),
  getSongThumbnails: vi.fn<(ids: string[]) => Promise<Record<string, string>>>(() => Promise.resolve({})),
  setSongThumbnailById: vi.fn<(id: string, image: string | null) => Promise<string | null>>(() => Promise.resolve(null)),
  readImageDataUrl: vi.fn<(path: string) => Promise<string>>(() => Promise.resolve("data:image/png;base64,PICKED")),
  setSongThumbnailFromPngDataUrl: vi.fn<(id: string, url: string) => Promise<string | null>>(() => Promise.resolve(null)),
  renameSave: vi.fn(),
  deleteSave: vi.fn(),
  listSongFolders: vi.fn(() => Promise.resolve([] as unknown[])),
  createSongFolder: vi.fn(),
  setSongMidi: vi.fn(),
  renameSong: vi.fn(),
  getSongSheet: vi.fn(),
}));
const dialogMocks = vi.hoisted(() => ({ open: vi.fn<() => Promise<unknown>>(() => Promise.resolve(null)), save: vi.fn() }));
vi.mock("@tauri-apps/plugin-dialog", () => dialogMocks);
vi.mock("../../lib/tauri", async () => {
  const actual = await vi.importActual<typeof import("../../lib/tauri")>("../../lib/tauri");
  return { ...actual, ...tauriMocks };
});

vi.mock("../../dialogs/ThumbnailCropDialog", () => ({
  ThumbnailCropDialog: (props: { source: string; onConfirm: (url: string) => void; onCancel: () => void }) => (
    <div data-testid="crop-dialog" data-source={props.source}>
      <button onClick={() => props.onConfirm("data:image/png;base64,CROPPED")}>confirm crop</button>
      <button onClick={props.onCancel}>cancel crop</button>
    </div>
  ),
}));

const engine = vi.hoisted(() => ({
  fileName: "song.mid",
  parts: [] as unknown[],
  tracks: [] as unknown[],
  pedalIntervals: [] as unknown[],
  saveCount: 0,
  originalBpm: 120,
  sheetBpm: 0,
  hasCompiledPedal: false,
  hasCompiledNotes: false,
  isGeneratingPedal: false,
  aiStats: null,
  aiCurves: null,
  finalNotes: [] as unknown[],
  defaultAiCurves: null,
  generatePedal: vi.fn(),
  resumeSave: vi.fn(),
  loadSaveForEditing: vi.fn(),
  loadSaveWithCurrentSettings: vi.fn(),
  loadFile: vi.fn(),
  loadTranslatedSheet: vi.fn(() => Promise.resolve()),
  openFileBrowser: vi.fn(),
}));
vi.mock("../../state/PlaybackEngineContext", () => ({ usePlaybackEngine: () => engine }));

function saveSummary(name: string, songName: string, tempo = 100) {
  return {
    path: `C:\\saves\\${name}.json`,
    filename: `${name}.json`,
    song_name: songName,
    song_id: `id-${songName}`,
    created: "2026-09-24T10:00:00",
    last_accessed: "2026-09-24T10:00:00",
    tempo,
    pedal_style: "ai",
    use_88_key_layout: false,
    humanization: [],
  };
}

const FLOW_TRACKS: TrackRow[] = [
  { index: 0, name: "Piano", instrument: "Grand", noteCount: 10, channel: 0 },
  { index: 1, name: "Bass line", instrument: "Bass", noteCount: 7, channel: 1 },
];

const flowSpies = vi.hoisted(() => ({ onFinish: vi.fn(), onCancel: vi.fn() }));

function DrawerHarness({ children }: { children: ReactNode }) {
  const [stack, setStack] = useState<DrawerStack>([]);
  const loadFlow = useLoadFlow({ setStack, onFinish: flowSpies.onFinish, onCancel: flowSpies.onCancel });
  return (
    <DrawerProvider value={{ stack, setStack, loadFlow }}>
      <DrawerToggles
        open={stack}
        disabled={loadFlow.flow !== null}
        onToggle={(id) => setStack((current) => toggleDrawer(current, id))}
      />
      <button onClick={() => loadFlow.expect()}>Expect flow</button>
      <button onClick={() => loadFlow.setFinishLabel("Generate saves")}>Label flow</button>
      <button onClick={() => loadFlow.startIfExpected(FLOW_TRACKS)}>Tracks ready</button>
      {children}
    </DrawerProvider>
  );
}

function tree(drawersOnly = false) {
  return (
    <LogProvider>
      <AppSettingsProvider>
        <PlaybackConfigProvider>
          <DrawerHarness>
            <PlaybackTab drawersOnly={drawersOnly} />
          </DrawerHarness>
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
  tauriMocks.getSongThumbnails.mockReset().mockResolvedValue({});
  tauriMocks.setSongThumbnailById.mockReset().mockResolvedValue(null);
  tauriMocks.readImageDataUrl.mockReset().mockResolvedValue("data:image/png;base64,PICKED");
  tauriMocks.setSongThumbnailFromPngDataUrl.mockReset().mockResolvedValue(null);
  dialogMocks.open.mockReset().mockResolvedValue(null);
  tauriMocks.listSongFolders.mockReset().mockResolvedValue([]);
  tauriMocks.createSongFolder.mockReset();
  tauriMocks.setSongMidi.mockReset();
  tauriMocks.renameSong.mockReset();
  engine.loadFile.mockReset();
});

async function openFolder(songName: string, count: number) {
  fireEvent.click(await screen.findByRole("button", { name: `${songName}, ${count} ${count === 1 ? "save" : "saves"}` }));
}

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
    expect(await findByText("song.mid")).toBeTruthy();
  });
});

describe("PlaybackTab removing a song's image from its folder", () => {
  it("Remove picture clears the picture of that folder and shows the placeholder", async () => {
    tauriMocks.listSaves.mockResolvedValue([saveSummary("one", "a.mid")]);
    tauriMocks.getSongThumbnails.mockResolvedValue({ "id-a.mid": "data:image/png;base64,OLD" });
    tauriMocks.setSongThumbnailById.mockResolvedValue(null);
    render(tree());
    await openFolder("a.mid", 1);
    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    const modal = within(document.querySelector(".modal") as HTMLElement);
    await waitFor(() => expect(document.querySelector(".modal img")?.getAttribute("src")).toBe("data:image/png;base64,OLD"));
    fireEvent.click(modal.getByRole("button", { name: "Remove picture" }));
    await waitFor(() => expect(tauriMocks.setSongThumbnailById).toHaveBeenCalledWith("id-a.mid", null));
    await waitFor(() => expect(document.querySelector(".modal img")).toBeNull());
    expect(modal.queryByRole("button", { name: "Remove picture" })).toBeNull();
    expect(dialogMocks.open).not.toHaveBeenCalled();
  });

  it("keeps the picture when removing fails", async () => {
    tauriMocks.listSaves.mockResolvedValue([saveSummary("one", "a.mid")]);
    tauriMocks.getSongThumbnails.mockResolvedValue({ "id-a.mid": "data:image/png;base64,OLD" });
    tauriMocks.setSongThumbnailById.mockRejectedValue("locked");
    render(tree());
    await openFolder("a.mid", 1);
    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    const modal = within(document.querySelector(".modal") as HTMLElement);
    await waitFor(() => expect(document.querySelector(".modal img")).not.toBeNull());
    fireEvent.click(modal.getByRole("button", { name: "Remove picture" }));
    await waitFor(() => expect(tauriMocks.setSongThumbnailById).toHaveBeenCalledWith("id-a.mid", null));
    expect(document.querySelector(".modal img")?.getAttribute("src")).toBe("data:image/png;base64,OLD");
  });
});

describe("PlaybackTab changing a song's image from its folder", () => {
  async function openEdit() {
    tauriMocks.listSaves.mockResolvedValue([saveSummary("one", "a.mid")]);
    render(tree());
    await openFolder("a.mid", 1);
    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    return within(document.querySelector(".modal") as HTMLElement).getByRole("button", { name: "Change picture" });
  }

  it("opens the crop picker on the picked image and saves the confirmed crop beside the title", async () => {
    tauriMocks.setSongThumbnailFromPngDataUrl.mockResolvedValue("data:image/png;base64,NEW");
    dialogMocks.open.mockResolvedValue("C:\\pics\\cover.png");
    fireEvent.click(await openEdit());
    const crop = await screen.findByTestId("crop-dialog");
    expect(tauriMocks.readImageDataUrl).toHaveBeenCalledWith("C:\\pics\\cover.png");
    expect(crop.getAttribute("data-source")).toBe("data:image/png;base64,PICKED");
    expect(tauriMocks.setSongThumbnailFromPngDataUrl).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("confirm crop"));
    await waitFor(() =>
      expect(tauriMocks.setSongThumbnailFromPngDataUrl).toHaveBeenCalledWith("id-a.mid", "data:image/png;base64,CROPPED"),
    );
    await waitFor(() =>
      expect(document.querySelector(".folder-view__head img")?.getAttribute("src")).toBe("data:image/png;base64,NEW"),
    );
    expect(screen.queryByTestId("crop-dialog")).toBeNull();
  });

  it("changes nothing when the picker is cancelled", async () => {
    dialogMocks.open.mockResolvedValue(null);
    fireEvent.click(await openEdit());
    await waitFor(() => expect(dialogMocks.open).toHaveBeenCalledTimes(1));
    expect(screen.queryByTestId("crop-dialog")).toBeNull();
    expect(tauriMocks.setSongThumbnailFromPngDataUrl).not.toHaveBeenCalled();
  });

  it("keeps the old image and saves nothing when the crop is cancelled", async () => {
    tauriMocks.getSongThumbnails.mockResolvedValue({ "id-a.mid": "data:image/png;base64,OLD" });
    dialogMocks.open.mockResolvedValue("C:\\pics\\cover.png");
    fireEvent.click(await openEdit());
    await screen.findByTestId("crop-dialog");
    fireEvent.click(screen.getByText("cancel crop"));
    expect(screen.queryByTestId("crop-dialog")).toBeNull();
    expect(tauriMocks.setSongThumbnailFromPngDataUrl).not.toHaveBeenCalled();
    expect(document.querySelector(".folder-view__head img")?.getAttribute("src")).toBe("data:image/png;base64,OLD");
  });

  it("does not open the crop picker when the picked file cannot be read", async () => {
    tauriMocks.readImageDataUrl.mockRejectedValue("That image is too large.");
    dialogMocks.open.mockResolvedValue("C:\\pics\\big.png");
    fireEvent.click(await openEdit());
    await waitFor(() => expect(tauriMocks.readImageDataUrl).toHaveBeenCalledTimes(1));
    expect(screen.queryByTestId("crop-dialog")).toBeNull();
  });

  it("keeps the old image when saving the crop fails", async () => {
    tauriMocks.getSongThumbnails.mockResolvedValue({ "id-a.mid": "data:image/png;base64,OLD" });
    tauriMocks.setSongThumbnailFromPngDataUrl.mockRejectedValue("locked");
    dialogMocks.open.mockResolvedValue("C:\\pics\\cover.png");
    fireEvent.click(await openEdit());
    await screen.findByTestId("crop-dialog");
    fireEvent.click(screen.getByText("confirm crop"));
    await waitFor(() => expect(tauriMocks.setSongThumbnailFromPngDataUrl).toHaveBeenCalledTimes(1));
    expect(document.querySelector(".folder-view__head img")?.getAttribute("src")).toBe("data:image/png;base64,OLD");
  });
});

describe("PlaybackTab song folders", () => {
  it("asks for the thumbnails of the songs that have saves, once per song", async () => {
    tauriMocks.listSaves.mockResolvedValue([
      saveSummary("one", "a.mid"),
      saveSummary("two", "a.mid"),
      saveSummary("three", "b.mid"),
    ]);
    render(tree());
    await waitFor(() => expect(tauriMocks.getSongThumbnails).toHaveBeenCalledWith(["id-a.mid", "id-b.mid"]));
  });

  it("shows a returned thumbnail on its folder and the placeholder on the others", async () => {
    tauriMocks.getSongThumbnails.mockResolvedValue({ "id-a.mid": "data:image/png;base64,AAA" });
    tauriMocks.listSaves.mockResolvedValue([saveSummary("one", "a.mid"), saveSummary("two", "b.mid")]);
    render(tree());
    await waitFor(() =>
      expect(document.querySelector(".folder-row img")?.getAttribute("src")).toBe("data:image/png;base64,AAA"),
    );
    expect(document.querySelectorAll(".folder-row__placeholder")).toHaveLength(1);
  });

  it("still shows the folders when the thumbnails cannot be read", async () => {
    tauriMocks.getSongThumbnails.mockRejectedValue("no library");
    tauriMocks.listSaves.mockResolvedValue([saveSummary("one", "a.mid")]);
    render(tree());
    await waitFor(() => expect(document.querySelectorAll(".folder-row__placeholder")).toHaveLength(1));
  });

  it("does not ask for thumbnails when there are no saves", async () => {
    render(tree());
    await waitFor(() => expect(tauriMocks.listSaves).toHaveBeenCalledTimes(1));
    expect(tauriMocks.getSongThumbnails).not.toHaveBeenCalled();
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
    await openFolder("a.mid", 2);
    expect(document.querySelectorAll(".save-track").length).toBe(2);
    expect(screen.queryByText("three")).toBeNull();

    fireEvent.click(screen.getByTitle("Back to folders"));
    fireEvent.click(screen.getByTitle("All saves"));
    await waitFor(() => expect(document.querySelectorAll(".load-save-dialog__group .btn--item").length).toBe(3));
  });

  it("shows every save when there are fewer than the limit", async () => {
    tauriMocks.listSaves.mockResolvedValue([saveSummary("one", "a.mid"), saveSummary("two", "a.mid")]);
    render(tree());
    await openFolder("a.mid", 2);
    expect(document.querySelectorAll(".save-track").length).toBe(2);
  });
});

describe("PlaybackTab opening the Load Save dialog", () => {
  it("More info shows the folder's information and opens no save dialog", async () => {
    tauriMocks.listSaves.mockResolvedValue([
      saveSummary("first", "a.mid", 90),
      saveSummary("second", "b.mid", 130),
    ]);
    render(tree());
    await openFolder("b.mid", 1);

    fireEvent.click(screen.getByRole("button", { name: "More info" }));

    expect(document.querySelector(".modal__title")?.textContent).toBe("Folder info");
    expect(document.querySelector(".load-save-dialog")).toBeNull();
    const modal = within(document.querySelector(".modal") as HTMLElement);
    expect(modal.queryByText("130%")).toBeNull();
    expect(modal.queryByText("second")).toBeNull();
    expect(modal.getByText("1 save")).toBeTruthy();
  });

  it("the All saves button opens the dialog with nothing selected", async () => {
    tauriMocks.listSaves.mockResolvedValue([saveSummary("first", "a.mid")]);
    render(tree());
    await screen.findByRole("button", { name: "a.mid, 1 save" });

    fireEvent.click(screen.getByTitle("All saves"));

    await waitFor(() => expect(screen.getByText("Select a save to see its details.")).toBeTruthy());
    expect(document.querySelector(".load-save-dialog__group .btn--active")).toBeNull();
  });

  it("reopening All saves does not keep the earlier selection", async () => {
    tauriMocks.listSaves.mockResolvedValue([saveSummary("first", "a.mid")]);
    render(tree());
    await screen.findByRole("button", { name: "a.mid, 1 save" });

    fireEvent.click(screen.getByTitle("All saves"));
    await waitFor(() => expect(document.querySelector(".load-save-dialog__group .btn--item")).not.toBeNull());
    fireEvent.click(document.querySelector(".load-save-dialog__group .btn--item") as HTMLElement);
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
          <DrawerHarness>
            <PlaybackTab />
          </DrawerHarness>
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
    await screen.findByRole("button", { name: "a.mid, 1 save" });
    fireEvent.click(screen.getByTitle("All saves"));
    await waitFor(() => expect(document.querySelector(".load-save-dialog__group .btn--item")).not.toBeNull());
    fireEvent.click(document.querySelector(".load-save-dialog__group .btn--item") as HTMLElement);
    await waitFor(() => expect(document.querySelector(".load-save-dialog__details-title")).not.toBeNull());
  }

  beforeEach(() => {
    engine.resumeSave.mockReset();
    engine.loadSaveForEditing.mockReset();
    engine.loadSaveWithCurrentSettings.mockReset();
  });

  it("opens no drawer when a save is loaded", async () => {
    await openSave();
    fireEvent.click(screen.getByRole("button", { name: "Load" }));
    expect(engine.resumeSave).toHaveBeenCalled();
    expect(document.querySelectorAll(".drawer[data-state='open']")).toHaveLength(0);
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

describe("PlaybackTab save row actions", () => {
  const SAVED_TEMPO = 90;
  const START_TEMPO = 100;
  const SAVE_PATH = `C:${"\\"}saves${"\\"}first.json`;

  async function expandRow() {
    tauriMocks.listSaves.mockResolvedValue([saveSummary("first", "a.mid", SAVED_TEMPO)]);
    render(treeWithProbe());
    await openFolder("a.mid", 1);
    const row = screen.getByText("first").closest(".save-track") as HTMLElement;
    fireEvent.click(within(row).getByRole("button", { name: "Save actions" }));
  }

  beforeEach(() => {
    engine.resumeSave.mockReset();
    engine.loadSaveForEditing.mockReset();
    engine.loadSaveWithCurrentSettings.mockReset();
    tauriMocks.renameSave.mockReset().mockResolvedValue(undefined);
    tauriMocks.deleteSave.mockReset().mockResolvedValue(undefined);
  });

  it("Load resumes the save with its own tempo, without opening the dialog", async () => {
    await expandRow();
    fireEvent.click(screen.getByRole("menuitem", { name: "Load" }));
    expect(engine.resumeSave).toHaveBeenCalledWith(SAVE_PATH, "first");
    await waitFor(() => expect(screen.getByTestId("tempo").textContent).toBe(String(SAVED_TEMPO)));
    expect(document.querySelector(".load-save-dialog")).toBeNull();
  });

  it("with the global settings option on, Load keeps the current tempo", async () => {
    tauriMocks.loadAppConfig.mockResolvedValue({ use_global_settings: true });
    await expandRow();
    fireEvent.click(screen.getByRole("menuitem", { name: "Load" }));
    await waitFor(() => expect(engine.loadSaveWithCurrentSettings).toHaveBeenCalledWith(SAVE_PATH, "first"));
    expect(engine.resumeSave).not.toHaveBeenCalled();
    expect(screen.getByTestId("tempo").textContent).toBe(String(START_TEMPO));
  });

  it("Load and Edit opens the save for editing", async () => {
    await expandRow();
    fireEvent.click(screen.getByRole("menuitem", { name: "Load and Edit" }));
    expect(engine.loadSaveForEditing).toHaveBeenCalledWith(SAVE_PATH, "first");
  });

  it("Rename renames the save file and refreshes the list", async () => {
    await expandRow();
    const ask = vi.spyOn(window, "prompt").mockReturnValue("second");
    fireEvent.click(screen.getByRole("menuitem", { name: "Rename" }));
    ask.mockRestore();
    await waitFor(() => expect(tauriMocks.renameSave).toHaveBeenCalledWith(SAVE_PATH, "second"));
    await waitFor(() => expect(tauriMocks.listSaves).toHaveBeenCalledTimes(2));
  });

  it("Delete removes the save file and refreshes the list", async () => {
    await expandRow();
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
    fireEvent.click(screen.getByRole("menuitem", { name: "Delete" }));
    confirm.mockRestore();
    await waitFor(() => expect(tauriMocks.deleteSave).toHaveBeenCalledWith(SAVE_PATH));
    await waitFor(() => expect(tauriMocks.listSaves).toHaveBeenCalledTimes(2));
  });
});

describe("PlaybackTab MIDI folders", () => {
  const FOLDER = { song_id: "f1", name: "New folder", midi_path: null as string | null };
  const MIDI = "C:\\midi\\Etude.mid";

  it("shows a folder from the library that has no saves", async () => {
    tauriMocks.listSongFolders.mockResolvedValue([FOLDER]);
    render(tree());
    expect(await screen.findByRole("button", { name: "New folder, 0 saves" })).toBeTruthy();
  });

  it("still shows the saves when the folder list cannot be read", async () => {
    tauriMocks.listSongFolders.mockRejectedValue(new Error("nope"));
    tauriMocks.listSaves.mockResolvedValue([saveSummary("first", "a.mid")]);
    render(tree());
    expect(await screen.findByRole("button", { name: "a.mid, 1 save" })).toBeTruthy();
  });

  describe("the add tile", () => {
    const PATHS = ["C:\\midi\\a.mid", "C:\\midi\\b.midi", "C:\\midi\\c.mid"];

    function folderFor(index: number) {
      return { song_id: `f${index}`, name: "New folder", midi_path: null as string | null };
    }

    function mockFolderCreation() {
      let next = 0;
      tauriMocks.createSongFolder.mockImplementation(async () => folderFor(next++));
      tauriMocks.setSongMidi.mockImplementation(async (songId: string, path: string) => ({
        song_id: songId,
        name: path,
        midi_path: path,
      }));
    }

    it("opens the picker for several MIDI files", async () => {
      dialogMocks.open.mockResolvedValue(null);
      render(tree());
      fireEvent.click(await screen.findByTitle("Add MIDI files"));
      await waitFor(() => expect(dialogMocks.open).toHaveBeenCalled());
      expect(dialogMocks.open).toHaveBeenCalledWith(
        expect.objectContaining({ multiple: true, filters: [{ name: "MIDI", extensions: ["mid", "midi"] }] }),
      );
    });

    it("makes one folder per picked file and gives each its own MIDI", async () => {
      mockFolderCreation();
      dialogMocks.open.mockResolvedValue(PATHS);
      render(tree());
      fireEvent.click(await screen.findByTitle("Add MIDI files"));
      await waitFor(() => expect(tauriMocks.setSongMidi).toHaveBeenCalledTimes(PATHS.length));
      expect(tauriMocks.createSongFolder).toHaveBeenCalledTimes(PATHS.length);
      expect(tauriMocks.setSongMidi.mock.calls).toEqual([
        ["f0", PATHS[0]],
        ["f1", PATHS[1]],
        ["f2", PATHS[2]],
      ]);
    });

    it("refreshes the folder list once, after all the files are added", async () => {
      mockFolderCreation();
      dialogMocks.open.mockResolvedValue(PATHS);
      render(tree());
      await waitFor(() => expect(tauriMocks.listSongFolders).toHaveBeenCalledTimes(1));
      fireEvent.click(await screen.findByTitle("Add MIDI files"));
      await waitFor(() => expect(tauriMocks.listSongFolders).toHaveBeenCalledTimes(2));
      expect(tauriMocks.setSongMidi).toHaveBeenCalledTimes(PATHS.length);
    });

    it("cancelling the picker adds nothing", async () => {
      dialogMocks.open.mockResolvedValue(null);
      render(tree());
      fireEvent.click(await screen.findByTitle("Add MIDI files"));
      await waitFor(() => expect(dialogMocks.open).toHaveBeenCalled());
      expect(tauriMocks.createSongFolder).not.toHaveBeenCalled();
    });

    it("an empty selection adds nothing", async () => {
      dialogMocks.open.mockResolvedValue([]);
      render(tree());
      fireEvent.click(await screen.findByTitle("Add MIDI files"));
      await waitFor(() => expect(dialogMocks.open).toHaveBeenCalled());
      expect(tauriMocks.createSongFolder).not.toHaveBeenCalled();
    });

    it("a single path from the picker still makes one folder", async () => {
      mockFolderCreation();
      dialogMocks.open.mockResolvedValue(PATHS[0]);
      render(tree());
      fireEvent.click(await screen.findByTitle("Add MIDI files"));
      await waitFor(() => expect(tauriMocks.setSongMidi).toHaveBeenCalledWith("f0", PATHS[0]));
      expect(tauriMocks.createSongFolder).toHaveBeenCalledTimes(1);
    });

    it("a file that is refused does not stop the others", async () => {
      mockFolderCreation();
      tauriMocks.setSongMidi.mockImplementation(async (songId: string, path: string) => {
        if (path === PATHS[1]) throw "That file is not a MIDI file.";
        return { song_id: songId, name: path, midi_path: path };
      });
      dialogMocks.open.mockResolvedValue(PATHS);
      render(tree());
      fireEvent.click(await screen.findByTitle("Add MIDI files"));
      await waitFor(() => expect(tauriMocks.setSongMidi).toHaveBeenCalledTimes(PATHS.length));
      expect(tauriMocks.setSongMidi).toHaveBeenCalledWith("f2", PATHS[2]);
    });

    it("a folder that cannot be created does not stop the others", async () => {
      let call = 0;
      tauriMocks.createSongFolder.mockImplementation(async () => {
        const index = call++;
        if (index === 0) throw "disk full";
        return folderFor(index);
      });
      tauriMocks.setSongMidi.mockImplementation(async (songId: string, path: string) => ({
        song_id: songId,
        name: path,
        midi_path: path,
      }));
      dialogMocks.open.mockResolvedValue(PATHS);
      render(tree());
      fireEvent.click(await screen.findByTitle("Add MIDI files"));
      await waitFor(() => expect(tauriMocks.setSongMidi).toHaveBeenCalledTimes(PATHS.length - 1));
      expect(tauriMocks.setSongMidi.mock.calls.map((c) => c[1])).toEqual([PATHS[1], PATHS[2]]);
    });

    it("shows the new folders once they are added", async () => {
      mockFolderCreation();
      dialogMocks.open.mockResolvedValue(PATHS.slice(0, 2));
      render(tree());
      fireEvent.click(await screen.findByTitle("Add MIDI files"));
      await waitFor(() => expect(tauriMocks.setSongMidi).toHaveBeenCalledTimes(2));
      tauriMocks.listSongFolders.mockResolvedValue([
        { song_id: "f0", name: "a.mid", midi_path: PATHS[0] },
        { song_id: "f1", name: "b.midi", midi_path: PATHS[1] },
      ]);
      fireEvent.click(screen.getByRole("button", { name: "Refresh list" }));
      expect(await screen.findByRole("button", { name: "a.mid, 0 saves" })).toBeTruthy();
      expect(screen.getByRole("button", { name: "b.midi, 0 saves" })).toBeTruthy();
    });
  });

  describe("edit dialog", () => {
    const ETUDE = { song_id: "f1", name: "Etude.mid", midi_path: MIDI };

    async function openEditDialog() {
      tauriMocks.listSongFolders.mockResolvedValue([ETUDE]);
      render(tree());
      fireEvent.click(await screen.findByRole("button", { name: "Etude.mid, 0 saves" }));
      fireEvent.click(screen.getByRole("button", { name: "Edit" }));
      return within(document.querySelector(".modal") as HTMLElement);
    }

    it("renames the folder through the library and shows the new name", async () => {
      const dialog = await openEditDialog();
      tauriMocks.renameSong.mockImplementation(async () => {
        tauriMocks.listSongFolders.mockResolvedValue([{ ...ETUDE, name: "Chopin" }]);
        return { ...ETUDE, name: "Chopin" };
      });
      fireEvent.change(dialog.getByLabelText("Name"), { target: { value: "Chopin" } });
      fireEvent.click(dialog.getByRole("button", { name: "Save" }));
      await waitFor(() => expect(tauriMocks.renameSong).toHaveBeenCalledWith("f1", "Chopin"));
      await waitFor(() => expect(document.querySelector(".modal")).toBeNull());
      expect(document.querySelector(".folder-view__title")?.textContent).toBe("Chopin");
    });

    it("a name the library refuses stays in the dialog with the reason", async () => {
      const dialog = await openEditDialog();
      tauriMocks.renameSong.mockRejectedValue("That name is already used.");
      fireEvent.change(dialog.getByLabelText("Name"), { target: { value: "Taken" } });
      fireEvent.click(dialog.getByRole("button", { name: "Save" }));
      expect(await screen.findByText("That name is already used.")).toBeTruthy();
      expect(document.querySelector(".modal")).not.toBeNull();
      expect(document.querySelector(".folder-view__title")?.textContent).toBe("Etude.mid");
    });

    it("saving without a change renames nothing", async () => {
      const dialog = await openEditDialog();
      fireEvent.click(dialog.getByRole("button", { name: "Save" }));
      await waitFor(() => expect(document.querySelector(".modal")).toBeNull());
      expect(tauriMocks.renameSong).not.toHaveBeenCalled();
    });

    it("Browse picks a MIDI file and the dialog shows the new location", async () => {
      const dialog = await openEditDialog();
      const next = "C:\\midi\\Nocturne.mid";
      dialogMocks.open.mockResolvedValue(next);
      tauriMocks.setSongMidi.mockImplementation(async () => {
        tauriMocks.listSongFolders.mockResolvedValue([{ song_id: "f1", name: "Nocturne.mid", midi_path: next }]);
        return { song_id: "f1", name: "Nocturne.mid", midi_path: next };
      });
      fireEvent.click(dialog.getByRole("button", { name: "Browse" }));
      await waitFor(() => expect(tauriMocks.setSongMidi).toHaveBeenCalledWith("f1", next));
      await waitFor(() => expect((dialog.getByLabelText("MIDI location") as HTMLInputElement).value).toBe(next));
      expect((dialog.getByLabelText("Name") as HTMLInputElement).value).toBe("Nocturne.mid");
    });

    it("Change picture crops the picked image, sets the picture of that folder and shows it in the dialog", async () => {
      const dialog = await openEditDialog();
      dialogMocks.open.mockResolvedValue("C:\\pics\\cover.png");
      tauriMocks.setSongThumbnailFromPngDataUrl.mockResolvedValue("data:image/png;base64,NEW");
      fireEvent.click(dialog.getByRole("button", { name: "Change picture" }));
      await screen.findByTestId("crop-dialog");
      fireEvent.click(screen.getByText("confirm crop"));
      await waitFor(() =>
        expect(tauriMocks.setSongThumbnailFromPngDataUrl).toHaveBeenCalledWith("f1", "data:image/png;base64,CROPPED"),
      );
      await waitFor(() =>
        expect(document.querySelector(".modal img")?.getAttribute("src")).toBe("data:image/png;base64,NEW"),
      );
    });
  });

  async function openEmptyFolder() {
    tauriMocks.listSongFolders.mockResolvedValue([FOLDER]);
    render(tree());
    fireEvent.click(await screen.findByRole("button", { name: "New folder, 0 saves" }));
  }

  async function browseFromEdit() {
    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    const modal = within(document.querySelector(".modal") as HTMLElement);
    fireEvent.click(modal.getByRole("button", { name: "Browse" }));
    return modal;
  }

  it("Browse in the Edit dialog picks a MIDI file, assigns it to the folder and refreshes", async () => {
    await openEmptyFolder();
    dialogMocks.open.mockResolvedValue(MIDI);
    tauriMocks.setSongMidi.mockImplementation(async () => {
      tauriMocks.listSongFolders.mockResolvedValue([{ song_id: "f1", name: "Etude.mid", midi_path: MIDI }]);
      return { song_id: "f1", name: "Etude.mid", midi_path: MIDI };
    });
    const modal = await browseFromEdit();
    await waitFor(() => expect(tauriMocks.setSongMidi).toHaveBeenCalledWith("f1", MIDI));
    expect(dialogMocks.open).toHaveBeenCalledWith(
      expect.objectContaining({ multiple: false, filters: [{ name: "MIDI", extensions: ["mid", "midi"] }] }),
    );
    await waitFor(() => expect((modal.getByLabelText("MIDI location") as HTMLInputElement).value).toBe(MIDI));
  });

  it("cancelling the MIDI picker changes nothing", async () => {
    await openEmptyFolder();
    dialogMocks.open.mockResolvedValue(null);
    await browseFromEdit();
    await waitFor(() => expect(dialogMocks.open).toHaveBeenCalled());
    expect(tauriMocks.setSongMidi).not.toHaveBeenCalled();
  });

  it("a rejected MIDI leaves the folder without a MIDI", async () => {
    await openEmptyFolder();
    dialogMocks.open.mockResolvedValue("C:\\midi\\a.txt");
    tauriMocks.setSongMidi.mockRejectedValue("That file is not a MIDI file.");
    const modal = await browseFromEdit();
    await waitFor(() => expect(tauriMocks.setSongMidi).toHaveBeenCalled());
    expect((modal.getByLabelText("MIDI location") as HTMLInputElement).value).toBe("");
  });

  it("Load MIDI loads the folder MIDI file into the player", async () => {
    tauriMocks.listSongFolders.mockResolvedValue([{ song_id: "f1", name: "Etude.mid", midi_path: MIDI }]);
    render(tree());
    fireEvent.click(await screen.findByRole("button", { name: "Etude.mid, 0 saves" }));
    fireEvent.click(screen.getByRole("button", { name: "Load MIDI" }));
    expect(engine.loadFile).toHaveBeenCalledWith(MIDI, "Etude.mid");
  });

  async function startFlow() {
    tauriMocks.listSongFolders.mockResolvedValue([{ song_id: "f1", name: "Etude.mid", midi_path: MIDI }]);
    render(tree());
    fireEvent.click(await screen.findByRole("button", { name: "Etude.mid, 0 saves" }));
    fireEvent.click(screen.getByRole("button", { name: "Load MIDI" }));
    fireEvent.click(screen.getByRole("button", { name: "Tracks ready" }));
  }

  function depthOf(label: string) {
    return document.querySelector(`.drawer[aria-label='${label}']`)?.getAttribute("data-depth");
  }

  function stateOf(label: string) {
    return document.querySelector(`.drawer[aria-label='${label}']`)?.getAttribute("data-state");
  }

  it("with drawersOnly shows no song list but still pulls out the Parts drawer for a flow that is expected", async () => {
    render(tree(true));
    expect(screen.queryByRole("button", { name: "Browse library" })).toBeNull();
    expect(document.querySelector(".playback-tab__file-page")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Tracks ready" }));
    expect(document.querySelectorAll(".drawer[data-state='open']")).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: "Expect flow" }));
    fireEvent.click(screen.getByRole("button", { name: "Tracks ready" }));
    expect(depthOf("Parts")).toBe("0");
  });

  it("a custom finish label replaces Load and play on the last step only", async () => {
    await startFlow();
    fireEvent.click(screen.getByRole("button", { name: "Label flow" }));
    const nextButton = () => document.querySelector(".drawer[data-state='open'] .drawer__cancel + .btn--accent") as HTMLElement;
    for (let step = 0; step < 3; step += 1) {
      fireEvent.click(nextButton());
    }
    expect(nextButton().textContent).toBe("Generate saves");
  });

  it("opens no drawer until the MIDI's parts are known, then pulls out the Parts drawer", async () => {
    tauriMocks.listSongFolders.mockResolvedValue([{ song_id: "f1", name: "Etude.mid", midi_path: MIDI }]);
    render(tree());
    fireEvent.click(await screen.findByRole("button", { name: "Etude.mid, 0 saves" }));
    fireEvent.click(screen.getByRole("button", { name: "Load MIDI" }));
    expect(document.querySelectorAll(".drawer[data-state='open']")).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: "Tracks ready" }));
    expect(depthOf("Parts")).toBe("0");
    const drawer = document.querySelector(".drawer[aria-label='Parts']") as HTMLElement;
    expect(within(drawer).getByText("Bass line")).toBeTruthy();
    expect(within(drawer).queryByRole("button", { name: "Back" })).toBeNull();
  });

  it("covers the window with the backdrop as soon as Play is pressed, before the parts are known", async () => {
    flowSpies.onCancel.mockClear();
    tauriMocks.listSongFolders.mockResolvedValue([{ song_id: "f1", name: "Etude.mid", midi_path: MIDI }]);
    render(tree());
    fireEvent.click(await screen.findByRole("button", { name: "Etude.mid, 0 saves" }));
    expect(document.querySelector(".drawer-backdrop")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Load MIDI" }));
    const backdrop = document.querySelector(".drawer-backdrop") as HTMLElement;
    expect(backdrop).not.toBeNull();
    fireEvent.click(backdrop);
    expect(document.querySelector(".drawer-backdrop")).not.toBeNull();
    expect(flowSpies.onCancel).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Tracks ready" }));
    expect(document.querySelectorAll(".drawer-backdrop")).toHaveLength(1);
    expect(depthOf("Parts")).toBe("0");
  });

  it("lists each part as a row with its details and hand assignment instead of a table", async () => {
    flowSpies.onFinish.mockClear();
    await startFlow();
    const parts = document.querySelector(".drawer[aria-label='Parts']") as HTMLElement;
    expect(parts.querySelector("table")).toBeNull();
    const rows = parts.querySelectorAll(".parts-list__row");
    expect(rows).toHaveLength(2);
    expect(rows[0].textContent).toContain("Piano");
    expect(rows[0].textContent).toContain("Grand");
    expect(rows[0].textContent).toContain("10");
    expect((within(rows[0] as HTMLElement).getByRole("combobox") as HTMLSelectElement).value).toBe("Auto-Detect");
    fireEvent.change(within(rows[0] as HTMLElement).getByRole("combobox"), { target: { value: "Left Hand" } });
    fireEvent.click(within(parts).getByRole("button", { name: "Next" }));
    fireEvent.click(within(document.querySelector(".drawer[aria-label='Playback']") as HTMLElement).getByRole("button", { name: "Next" }));
    fireEvent.click(within(document.querySelector(".drawer[aria-label='Pedal']") as HTMLElement).getByRole("button", { name: "Next" }));
    fireEvent.click(within(document.querySelector(".drawer[aria-label='Humanize']") as HTMLElement).getByRole("button", { name: "Load and play" }));
    expect(flowSpies.onFinish).toHaveBeenCalledWith([
      { index: 0, role: "Left Hand" },
      { index: 1, role: "Auto-Detect" },
    ]);
  });

  it("puts a Part and Hand assignment header above the rows, outside the scrolling body", async () => {
    await startFlow();
    const parts = document.querySelector(".drawer[aria-label='Parts']") as HTMLElement;
    const head = parts.querySelector(".drawer__head") as HTMLElement;
    expect(head.textContent).toBe("PartHand assignment");
    expect(parts.querySelector(".drawer__body")?.contains(head)).toBe(false);
    expect(parts.querySelector(".drawer[aria-label='Playback'] .drawer__head")).toBeNull();
    expect(document.querySelector(".drawer[aria-label='Playback'] .drawer__head")).toBeNull();
  });

  it("shows Back as an icon left of the header icon, in the current drawer only and never on step 1", async () => {
    await startFlow();
    const drawerOf = (label: string) => document.querySelector(`.drawer[aria-label='${label}']`) as HTMLElement;
    expect(within(drawerOf("Parts")).queryByRole("button", { name: "Back" })).toBeNull();
    fireEvent.click(within(drawerOf("Parts")).getByRole("button", { name: "Next" }));
    const back = within(drawerOf("Playback")).getByRole("button", { name: "Back" });
    expect(back.textContent).toBe("");
    expect(back.querySelector("svg")).not.toBeNull();
    expect(drawerOf("Playback").querySelector(".drawer__heading")?.firstElementChild).toBe(back);
    expect(within(drawerOf("Parts")).queryByRole("button", { name: "Back" })).toBeNull();
    fireEvent.click(within(drawerOf("Playback")).getByRole("button", { name: "Next" }));
    expect(within(drawerOf("Playback")).queryByRole("button", { name: "Back" })).toBeNull();
    expect(within(drawerOf("Pedal")).getAllByRole("button", { name: "Back" })).toHaveLength(1);
    fireEvent.click(within(drawerOf("Pedal")).getByRole("button", { name: "Next" }));
    expect(within(drawerOf("Pedal")).queryByRole("button", { name: "Back" })).toBeNull();
    expect(within(drawerOf("Humanize")).getAllByRole("button", { name: "Back" })).toHaveLength(1);
    expect(within(drawerOf("Humanize")).queryByText("Back")).toBeNull();
  });

  it("draws a right caret after the Next label, and none on Load and play", async () => {
    await startFlow();
    const drawerOf = (label: string) => document.querySelector(`.drawer[aria-label='${label}']`) as HTMLElement;
    const next = within(drawerOf("Parts")).getByRole("button", { name: "Next" });
    expect(next.lastElementChild?.tagName.toLowerCase()).toBe("svg");
    expect(next.firstChild?.textContent).toBe("Next");
    fireEvent.click(next);
    fireEvent.click(within(drawerOf("Playback")).getByRole("button", { name: "Next" }));
    fireEvent.click(within(drawerOf("Pedal")).getByRole("button", { name: "Next" }));
    const finish = within(drawerOf("Humanize")).getByRole("button", { name: "Load and play" });
    expect(finish.querySelector("svg")).toBeNull();
  });

  it("gives every drawer a large heading, and a divider under the bar, above the Parts column header", async () => {
    await startFlow();
    for (const label of ["Parts", "Playback", "Pedal", "Humanize"]) {
      expect(document.querySelector(`.drawer[aria-label='${label}'] .drawer__title--heading`)?.textContent).toBe(label);
    }
    expect(document.querySelector(".drawer[aria-label='Parts'] .drawer__bar--divided")).not.toBeNull();
    expect(document.querySelector(".drawer[aria-label='Playback'] .drawer__bar--divided")).not.toBeNull();
    expect(document.querySelector(".drawer[aria-label='Pedal'] .drawer__bar--divided")).not.toBeNull();
    expect(document.querySelector(".drawer[aria-label='Humanize'] .drawer__bar--divided")).not.toBeNull();
  });

  it("cancels the whole load from a Cancel button in the title bar of every step", async () => {
    flowSpies.onCancel.mockClear();
    await startFlow();
    fireEvent.click(within(document.querySelector(".drawer[aria-label='Parts'] .drawer__actions") as HTMLElement).getByRole("button", { name: "Cancel" }));
    expect(flowSpies.onCancel).toHaveBeenCalledTimes(1);
    expect(document.querySelectorAll(".drawer[data-state='open']")).toHaveLength(0);
  });

  it("steps Parts, Playback, Pedal, Humanize with Next and keeps every earlier step stacked behind", async () => {
    await startFlow();
    fireEvent.click(within(document.querySelector(".drawer[aria-label='Parts']") as HTMLElement).getByRole("button", { name: "Next" }));
    expect(depthOf("Playback")).toBe("0");
    expect(depthOf("Parts")).toBe("1");
    fireEvent.click(within(document.querySelector(".drawer[aria-label='Playback']") as HTMLElement).getByRole("button", { name: "Next" }));
    expect(depthOf("Pedal")).toBe("0");
    expect(depthOf("Playback")).toBe("1");
    expect(depthOf("Parts")).toBe("2");
    fireEvent.click(within(document.querySelector(".drawer[aria-label='Pedal']") as HTMLElement).getByRole("button", { name: "Next" }));
    expect(depthOf("Humanize")).toBe("0");
    expect(depthOf("Pedal")).toBe("1");
    expect(depthOf("Playback")).toBe("2");
    expect(depthOf("Parts")).toBe("3");
  });

  it("finishes from Humanize with Load and play, handing over the chosen parts", async () => {
    flowSpies.onFinish.mockClear();
    await startFlow();
    const parts = document.querySelector(".drawer[aria-label='Parts']") as HTMLElement;
    fireEvent.click(within(parts).getAllByRole("checkbox")[1]);
    fireEvent.click(within(parts).getByRole("button", { name: "Next" }));
    fireEvent.click(within(document.querySelector(".drawer[aria-label='Playback']") as HTMLElement).getByRole("button", { name: "Next" }));
    fireEvent.click(within(document.querySelector(".drawer[aria-label='Pedal']") as HTMLElement).getByRole("button", { name: "Next" }));
    const humanize = document.querySelector(".drawer[aria-label='Humanize']") as HTMLElement;
    expect(within(humanize).queryByRole("button", { name: "Next" })).toBeNull();
    fireEvent.click(within(humanize).getByRole("button", { name: "Load and play" }));
    expect(flowSpies.onFinish).toHaveBeenCalledWith([{ index: 0, role: "Auto-Detect" }]);
    expect(document.querySelectorAll(".drawer[data-state='open']")).toHaveLength(0);
  });

  it("goes back with Back and by pressing the drawer peeking behind", async () => {
    await startFlow();
    fireEvent.click(within(document.querySelector(".drawer[aria-label='Parts']") as HTMLElement).getByRole("button", { name: "Next" }));
    fireEvent.click(within(document.querySelector(".drawer[aria-label='Playback']") as HTMLElement).getByRole("button", { name: "Next" }));
    fireEvent.click(within(document.querySelector(".drawer[aria-label='Pedal']") as HTMLElement).getByRole("button", { name: "Next" }));
    fireEvent.click(within(document.querySelector(".drawer[aria-label='Humanize']") as HTMLElement).getByRole("button", { name: "Back" }));
    expect(depthOf("Pedal")).toBe("0");
    fireEvent.click(within(document.querySelector(".drawer[aria-label='Pedal']") as HTMLElement).getByRole("button", { name: "Back" }));
    expect(depthOf("Playback")).toBe("0");
    fireEvent.pointerDown(document.querySelector(".drawer[aria-label='Parts']") as HTMLElement);
    expect(depthOf("Parts")).toBe("0");
    expect(stateOf("Playback")).toBe("closed");
  });

  it("jumps straight back to the step whose strip is pressed", async () => {
    await startFlow();
    fireEvent.click(within(document.querySelector(".drawer[aria-label='Parts']") as HTMLElement).getByRole("button", { name: "Next" }));
    fireEvent.click(within(document.querySelector(".drawer[aria-label='Playback']") as HTMLElement).getByRole("button", { name: "Next" }));
    fireEvent.click(within(document.querySelector(".drawer[aria-label='Pedal']") as HTMLElement).getByRole("button", { name: "Next" }));
    fireEvent.pointerDown(document.querySelector(".drawer[aria-label='Parts']") as HTMLElement);
    expect(depthOf("Parts")).toBe("0");
    expect(stateOf("Humanize")).toBe("closed");
    expect(stateOf("Pedal")).toBe("closed");
    expect(stateOf("Playback")).toBe("closed");
  });

  it("keeps the part choices when going back to Parts", async () => {
    await startFlow();
    const parts = document.querySelector(".drawer[aria-label='Parts']") as HTMLElement;
    fireEvent.click(within(parts).getAllByRole("checkbox")[1]);
    fireEvent.click(within(parts).getByRole("button", { name: "Next" }));
    fireEvent.click(within(document.querySelector(".drawer[aria-label='Playback']") as HTMLElement).getByRole("button", { name: "Back" }));
    expect((within(document.querySelector(".drawer[aria-label='Parts']") as HTMLElement).getAllByRole("checkbox")[1] as HTMLInputElement).checked).toBe(false);
  });

  it("cancels the whole load with Cancel or Escape, and has no close button during the flow", async () => {
    flowSpies.onCancel.mockClear();
    await startFlow();
    fireEvent.click(within(document.querySelector(".drawer[aria-label='Parts']") as HTMLElement).getByRole("button", { name: "Next" }));
    expect(screen.queryByRole("button", { name: "Close Playback" })).toBeNull();
    fireEvent.click(within(document.querySelector(".drawer[aria-label='Playback']") as HTMLElement).getByRole("button", { name: "Cancel" }));
    expect(flowSpies.onCancel).toHaveBeenCalledTimes(1);
    expect(document.querySelectorAll(".drawer[data-state='open']")).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: "Load MIDI" }));
    fireEvent.click(screen.getByRole("button", { name: "Tracks ready" }));
    fireEvent.keyDown(window, { key: "Escape" });
    expect(flowSpies.onCancel).toHaveBeenCalledTimes(2);
    expect(document.querySelectorAll(".drawer[data-state='open']")).toHaveLength(0);
  });

  it("leaves the Playback, Pedal and Humanize toggles standalone and switched off while a load runs", async () => {
    await startFlow();
    expect((screen.getByRole("button", { name: "Playback options" }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Pedal options" }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Humanize options" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("a folder made from saves can load its MIDI once the library knows the path", async () => {
    tauriMocks.listSaves.mockResolvedValue([saveSummary("first", "a.mid")]);
    tauriMocks.listSongFolders.mockResolvedValue([{ song_id: "id-a.mid", name: "a.mid", midi_path: MIDI }]);
    render(tree());
    await openFolder("a.mid", 1);
    fireEvent.click(screen.getByRole("button", { name: "Load MIDI" }));
    expect(engine.loadFile).toHaveBeenCalledWith(MIDI, "Etude.mid");
  });
});

describe("PlaybackTab text sheet songs", () => {
  const MIDI = "C:\\midi\\Etude.mid";
  const SHEET_FOLDER = { song_id: "t1", name: "Nocturne", midi_path: null, source: "text_sheet" };

  beforeEach(() => {
    engine.loadTranslatedSheet.mockClear();
    engine.loadFile.mockClear();
    tauriMocks.getSongSheet.mockReset().mockResolvedValue({ text: "t y u", bpm: 96 });
  });

  it("Load sheet loads the stored sheet and its bpm for that song instead of a MIDI file", async () => {
    tauriMocks.listSongFolders.mockResolvedValue([SHEET_FOLDER]);
    render(tree());
    fireEvent.click(await screen.findByRole("button", { name: "Nocturne, 0 saves" }));
    fireEvent.click(screen.getByRole("button", { name: "Load sheet" }));
    await waitFor(() => expect(engine.loadTranslatedSheet).toHaveBeenCalledWith("t y u", 96, "t1"));
    expect(tauriMocks.getSongSheet).toHaveBeenCalledWith("t1");
    expect(engine.loadFile).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Load MIDI" })).toBeNull();
  });

  it("Load sheet is enabled even though the song has no MIDI path", async () => {
    tauriMocks.listSongFolders.mockResolvedValue([SHEET_FOLDER]);
    render(tree());
    fireEvent.click(await screen.findByRole("button", { name: "Nocturne, 0 saves" }));
    expect((screen.getByRole("button", { name: "Load sheet" }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("logs the failure and loads nothing when the stored sheet cannot be read", async () => {
    tauriMocks.getSongSheet.mockRejectedValue("That song has no stored sheet.");
    tauriMocks.listSongFolders.mockResolvedValue([SHEET_FOLDER]);
    render(tree());
    fireEvent.click(await screen.findByRole("button", { name: "Nocturne, 0 saves" }));
    fireEvent.click(screen.getByRole("button", { name: "Load sheet" }));
    await waitFor(() => expect(engine.loadTranslatedSheet).not.toHaveBeenCalled());
    await waitFor(() => expect(screen.getByRole("button", { name: "Load sheet" })).toBeTruthy());
  });

  it("does not wait for a parts flow that a sheet never starts, so no overlay is left over the app", async () => {
    tauriMocks.listSongFolders.mockResolvedValue([SHEET_FOLDER]);
    render(tree());
    fireEvent.click(await screen.findByRole("button", { name: "Nocturne, 0 saves" }));
    fireEvent.click(screen.getByRole("button", { name: "Load sheet" }));
    await waitFor(() => expect(engine.loadTranslatedSheet).toHaveBeenCalled());
    expect(document.querySelector(".drawer-backdrop")).toBeNull();
  });

  it("a folder without a source still loads its MIDI file", async () => {
    tauriMocks.listSongFolders.mockResolvedValue([{ song_id: "f1", name: "Etude.mid", midi_path: MIDI }]);
    render(tree());
    fireEvent.click(await screen.findByRole("button", { name: "Etude.mid, 0 saves" }));
    fireEvent.click(screen.getByRole("button", { name: "Load MIDI" }));
    expect(engine.loadFile).toHaveBeenCalledWith(MIDI, "Etude.mid");
    expect(engine.loadTranslatedSheet).not.toHaveBeenCalled();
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
    fireEvent.click(screen.getByRole("button", { name: "Humanize options" }));
    fireEvent.click(within(document.querySelector(".drawer[aria-label='Humanize']") as HTMLElement).getByRole("button", { name: /^Custom/ }));
    fireEvent.click(screen.getByRole("button", { name: "Create new preset" }));
    await waitFor(() => expect(document.querySelector(".playback-tab__humanize-page")).not.toBeNull());
    fireEvent.click(screen.getByRole("button", { name: "HANDS & IMPERFECTION" }));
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
    fireEvent.click(screen.getByRole("button", { name: "Humanize options" }));
    fireEvent.click(within(document.querySelector(".drawer[aria-label='Humanize']") as HTMLElement).getByRole("button", { name: /^Custom/ }));
    fireEvent.click(screen.getByRole("button", { name: "Create new preset" }));
    await waitFor(() => expect(screen.getByText("Invert Sway")).toBeTruthy());
    const label = screen.getByText("Invert Sway").closest("label") as HTMLElement;
    expect(label.parentElement?.className).toBe("control-row hum-row__indent");
    expect(label.nextElementSibling?.className).toBe("info-tip");
  });
});

describe("PlaybackTab generate pedal events button is a PedalAI only option", () => {
  async function openPlaybackPage() {
    render(tree());
    fireEvent.click(screen.getByRole("button", { name: "Pedal options" }));
    await waitFor(() => expect(screen.getByText("Generate pedal events")).toBeTruthy());
  }

  function generateButton(): HTMLButtonElement {
    return screen.getByText("Generate pedal events") as HTMLButtonElement;
  }

  function chooseStyle(label: string) {
    fireEvent.click(within(screen.getByRole("group", { name: "Pedal" })).getByRole("button", { name: new RegExp(`^${label}`) }));
  }

  it("is enabled for the default style once the notes are compiled", async () => {
    engine.hasCompiledNotes = true;
    await openPlaybackPage();
    expect(generateButton().disabled).toBe(false);
  });

  it("is hidden, button and hint, when the pedal is turned off", async () => {
    engine.hasCompiledNotes = true;
    await openPlaybackPage();
    chooseStyle("PedalAI");
    await waitFor(() => expect(screen.queryByText("Generate pedal events")).toBeNull());
    expect(screen.queryByText("PEDAL AI THRESHOLDS")).toBeNull();
    expect(document.querySelector(".pedal-thresholds__hint")).toBeNull();
  });

  it("is hidden for Adaptive and comes back with PedalAI", async () => {
    engine.hasCompiledNotes = true;
    await openPlaybackPage();
    chooseStyle("Adaptive");
    await waitFor(() => expect(screen.queryByText("Generate pedal events")).toBeNull());
    expect(screen.queryByText("PEDAL AI THRESHOLDS")).toBeNull();
    chooseStyle("PedalAI");
    await waitFor(() => expect(generateButton().disabled).toBe(false));
  });

  it("stays disabled without compiled notes for PedalAI, with the song hint", async () => {
    engine.hasCompiledNotes = false;
    await openPlaybackPage();
    expect(generateButton().disabled).toBe(true);
    expect(document.querySelector(".pedal-thresholds__hint")?.textContent).toBe("Load a song first.");
  });
});

describe("PlaybackTab humanize card reset buttons", () => {
  async function openHumanize() {
    render(tree());
    fireEvent.click(screen.getByRole("button", { name: "Humanize options" }));
    fireEvent.click(within(document.querySelector(".drawer[aria-label='Humanize']") as HTMLElement).getByRole("button", { name: /^Custom/ }));
    fireEvent.click(screen.getByRole("button", { name: "Create new preset" }));
    await waitFor(() => expect(screen.getByRole("switch", { name: "Vary Timing" })).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: "HANDS & IMPERFECTION" }));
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

describe("PlaybackTab humanize custom controls", () => {
  const HUMANIZE_DRAWER = ".drawer[aria-label='Humanize']";

  function humanizeDrawer(): HTMLElement {
    return document.querySelector(HUMANIZE_DRAWER) as HTMLElement;
  }

  function openGrid() {
    render(tree());
    fireEvent.click(screen.getByRole("button", { name: "Humanize options" }));
  }

  async function openHumanize() {
    openGrid();
    fireEvent.click(within(humanizeDrawer()).getByRole("button", { name: /^Custom/ }));
    fireEvent.click(screen.getByRole("button", { name: "Create new preset" }));
    await waitFor(() => expect(screen.getByRole("switch", { name: "Vary Timing" })).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: "HANDS & IMPERFECTION" }));
  }

  function switchNamed(name: string): HTMLElement {
    return screen.getByRole("switch", { name });
  }

  function isOn(name: string): boolean {
    return switchNamed(name).getAttribute("aria-checked") === "true";
  }

  function pressedTiles(): string[] {
    return [...humanizeDrawer().querySelectorAll(".humanize-grid button[aria-pressed='true']")].map(
      (el) => el.querySelector(".humanize-grid__label")?.textContent ?? "",
    );
  }

  it("shows the three humanize cards and no presets card, none nested inside another card", async () => {
    await openHumanize();
    const titles = [...document.querySelectorAll(".playback-tab__humanize-page .card__title")].map((t) => t.textContent);
    expect(titles).toEqual(["GENERAL SETTINGS", "TIMING & FEEL", "HANDS & IMPERFECTION"]);
    expect(document.querySelectorAll(".playback-tab__humanize-page .card .card")).toHaveLength(0);
  });

  it("has no preset row, no New preset button and no delete buttons", async () => {
    await openHumanize();
    expect(document.querySelector(".preset-row")).toBeNull();
    expect(screen.queryByRole("button", { name: "New preset" })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Delete / })).toBeNull();
  });

  it("starts with every switch off and no tile pressed", async () => {
    await openHumanize();
    for (const name of ["Vary Timing", "Vary Articulation", "Tempo Sway", "Hand Drift", "Mistake Chance"]) {
      expect(isOn(name)).toBe(false);
    }
    backToGrid();
    expect(pressedTiles()).toEqual([]);
  });

  it("Pro leaves mistakes off", async () => {
    openGrid();
    fireEvent.click(within(humanizeDrawer()).getByRole("button", { name: /^Pro/ }));
    fireEvent.click(within(humanizeDrawer()).getByRole("button", { name: /^Custom/ }));
    fireEvent.click(screen.getByRole("button", { name: "Create new preset" }));
    await waitFor(() => expect(isOn("Vary Timing")).toBe(true));
    expect(isOn("Mistake Chance")).toBe(false);
  });

  it("a config saved by an older version with humanization on shows Custom pressed", async () => {
    tauriMocks.loadAppConfig.mockResolvedValue({ enable_vary_timing: true, value_timing_variance: 0.037 });
    openGrid();
    await waitFor(() => expect(pressedTiles()).toEqual(["Custom"]));
    fireEvent.click(within(humanizeDrawer()).getByRole("button", { name: /^Custom/ }));
    fireEvent.click(screen.getByRole("button", { name: "Create new preset" }));
    await waitFor(() => expect(isOn("Vary Timing")).toBe(true));
  });

  it("a config saved by an older version with nothing on shows no tile pressed", async () => {
    tauriMocks.loadAppConfig.mockResolvedValue({ enable_vary_timing: false, tempo: 120 });
    openGrid();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(pressedTiles()).toEqual([]);
  });

  it("the Mistake Chance slider stops at 5 percent", async () => {
    await openHumanize();
    const row = screen.getByText("Mistake Chance").closest(".hum-row") as HTMLElement;
    const spinbox = row.querySelector(".slider-spinbox__spinbox") as HTMLInputElement;
    expect(spinbox.max).toBe("5");
  });
});

describe("PlaybackTab Info page", () => {
  it("no longer carries the hover loaded parts sidebar, which now drops down from the file header", async () => {
    render(tree());
    await waitFor(() => expect(document.querySelector(".playback-tab__file-page")).not.toBeNull());
    expect(document.querySelector("aside.side-panel")).toBeNull();
    expect(screen.queryByText("LOADED PARTS")).toBeNull();
    expect(document.querySelector(".tab-page__page--with-overlay")).toBeNull();
  });
});

describe("PlaybackTab accordion layout", () => {
  async function openSubTab(name: string, section: string) {
    render(tree());
    fireEvent.click(screen.getByRole("button", { name: `${name} options` }));
    if (name === "Humanize") {
      fireEvent.click(within(document.querySelector(".drawer[aria-label='Humanize']") as HTMLElement).getByRole("button", { name: /^Custom/ }));
      fireEvent.click(screen.getByRole("button", { name: "Create new preset" }));
      await screen.findByText(section);
      return;
    }
    await screen.findByText(section);
  }

  it("shows Tempo, Performance and Options flat and always visible in the Playback drawer", async () => {
    await openSubTab("Playback", "TEMPO");
    const page = document.querySelector(".playback-tab__playback-page") as HTMLElement;
    const headings = [...page.querySelectorAll(".pedal-section__title")].map((title) => title.textContent);
    expect(headings).toEqual(["TEMPO", "PERFORMANCE", "OPTIONS"]);
    expect(page.querySelector(".card")).toBeNull();
    expect(page.querySelector("button[aria-expanded]")).toBeNull();
    expect(screen.queryByTitle("Reset")).toBeNull();
    expect(within(page).getByRole("switch", { name: "Countdown" })).toBeTruthy();
  });

  it("shows the Custom humanization sections as plain headers with every control visible", async () => {
    await openSubTab("Humanize", "TIMING & FEEL");
    for (const title of ["GENERAL SETTINGS", "TIMING & FEEL", "HANDS & IMPERFECTION"]) {
      expect(screen.queryByRole("button", { name: title })).toBeNull();
      const row = screen.getByText(title).closest(".card__title-row") as HTMLElement;
      expect(row.querySelector("button[aria-expanded]")).toBeNull();
      expect(row.querySelector(".card__summary")).toBeNull();
    }
    for (const name of ["Humanize all", "Simulate Hands", "Chord Roll", "Vary Timing", "Hand Drift", "Mistake Chance"]) {
      expect(screen.getByRole("switch", { name })).toBeTruthy();
    }
  });
});

function LayerHarness({ children }: { children: ReactNode }) {
  const [stack, setStack] = useState<DrawerStack>([]);
  const [layer, setLayer] = useState<HTMLElement | null>(null);
  return (
    <DrawerProvider value={{ stack, setStack, layer }}>
      <DrawerToggles open={stack} onToggle={(id) => setStack((current) => toggleDrawer(current, id))} />
      {children}
      <div ref={setLayer} className="drawer-layer" />
    </DrawerProvider>
  );
}

describe("PlaybackTab drawers in a window level layer", () => {
  function renderLayered() {
    return render(
      <LogProvider>
        <AppSettingsProvider>
          <PlaybackConfigProvider>
            <LayerHarness>
              <PlaybackTab />
            </LayerHarness>
          </PlaybackConfigProvider>
        </AppSettingsProvider>
      </LogProvider>,
    );
  }

  it("draws the drawers in the layer instead of inside the page", async () => {
    renderLayered();
    await screen.findByRole("button", { name: "Playback options" });
    const layer = document.querySelector(".drawer-layer") as HTMLElement;
    expect(layer.querySelectorAll(".drawer")).toHaveLength(4);
    expect(document.querySelector(".playback-tab .drawer")).toBeNull();
  });

  it("draws the backdrop in the layer too, so it covers the whole window", async () => {
    renderLayered();
    fireEvent.click(await screen.findByRole("button", { name: "Playback options" }));
    const layer = document.querySelector(".drawer-layer") as HTMLElement;
    expect(layer.querySelector(".drawer-backdrop")).not.toBeNull();
    expect(document.querySelector(".playback-tab .drawer-backdrop")).toBeNull();
    fireEvent.click(layer.querySelector(".drawer-backdrop") as HTMLElement);
    expect(document.querySelectorAll(".drawer[data-state='open']")).toHaveLength(0);
  });

  it("keeps the apply toast in the layer so it stays above an open drawer", async () => {
    renderLayered();
    await screen.findByRole("button", { name: "Playback options" });
    expect((document.querySelector(".drawer-layer") as HTMLElement).querySelector(".apply-toast")).not.toBeNull();
  });
});

describe("PlaybackTab settings drawers", () => {
  function drawer(name: string): HTMLElement {
    return document.querySelector(`.drawer[aria-label="${name}"]`) as HTMLElement;
  }

  function backdrop(): HTMLElement | null {
    return document.querySelector(".drawer-backdrop");
  }

  it("has no backdrop while no drawer is open", () => {
    render(tree());
    expect(backdrop()).toBeNull();
  });

  it("covers everything behind the drawers with a backdrop while one is open", () => {
    render(tree());
    fireEvent.click(screen.getByRole("button", { name: "Playback options" }));
    expect(backdrop()).not.toBeNull();
  });

  it("closes every open drawer when the backdrop is clicked", () => {
    render(tree());
    fireEvent.click(screen.getByRole("button", { name: "Playback options" }));
    fireEvent.click(screen.getByRole("button", { name: "Humanize options" }));
    fireEvent.click(backdrop() as HTMLElement);
    expect(document.querySelectorAll(".drawer[data-state='open']")).toHaveLength(0);
    expect(backdrop()).toBeNull();
  });

  it("consumes the click so it never reaches what is behind", () => {
    const behind = vi.fn();
    render(<div onClick={behind}>{tree()}</div>);
    fireEvent.click(screen.getByRole("button", { name: "Playback options" }));
    behind.mockClear();
    fireEvent.click(backdrop() as HTMLElement);
    expect(behind).not.toHaveBeenCalled();
  });

  it("keeps the drawers open when a click lands inside one", () => {
    render(tree());
    fireEvent.click(screen.getByRole("button", { name: "Playback options" }));
    fireEvent.click(screen.getByRole("button", { name: "Humanize options" }));
    fireEvent.click(drawer("Humanize"));
    fireEvent.click(drawer("Playback"));
    expect(document.querySelectorAll(".drawer[data-state='open']")).toHaveLength(2);
  });

  it("cancels the whole load when the backdrop is clicked during the step-by-step flow", async () => {
    flowSpies.onCancel.mockClear();
    tauriMocks.listSongFolders.mockResolvedValue([{ song_id: "f1", name: "Etude.mid", midi_path: "C:\\midi\\Etude.mid" }]);
    render(tree());
    fireEvent.click(await screen.findByRole("button", { name: "Etude.mid, 0 saves" }));
    fireEvent.click(screen.getByRole("button", { name: "Load MIDI" }));
    fireEvent.click(screen.getByRole("button", { name: "Tracks ready" }));
    fireEvent.click(backdrop() as HTMLElement);
    expect(flowSpies.onCancel).toHaveBeenCalledTimes(1);
    expect(document.querySelectorAll(".drawer[data-state='open']")).toHaveLength(0);
  });

  function states() {
    return [drawer("Playback").dataset.state, drawer("Humanize").dataset.state];
  }

  it("starts with both drawers closed and their pages not drawn", () => {
    render(tree());
    expect(states()).toEqual(["closed", "closed"]);
    expect(document.querySelector(".playback-tab__playback-page")).toBeNull();
    expect(document.querySelector(".playback-tab__humanize-page")).toBeNull();
    expect(document.querySelector(".playback-tab__file-page")).not.toBeNull();
  });

  it("opens a drawer from its rail handle and keeps the main page behind it", async () => {
    render(tree());
    const handle = screen.getByRole("button", { name: "Playback options" });
    expect(handle).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(handle);
    await screen.findByText("TEMPO");
    expect(states()).toEqual(["open", "closed"]);
    expect(handle).toHaveAttribute("aria-pressed", "true");
    expect(document.querySelector(".playback-tab__file-page")).not.toBeNull();
  });

  it("closes a drawer with its handle and with its close button", () => {
    render(tree());
    fireEvent.click(screen.getByRole("button", { name: "Humanize options" }));
    fireEvent.click(screen.getByRole("button", { name: "Humanize options" }));
    expect(states()).toEqual(["closed", "closed"]);
    fireEvent.click(screen.getByRole("button", { name: "Humanize options" }));
    fireEvent.click(screen.getByRole("button", { name: "Close Humanize" }));
    expect(states()).toEqual(["closed", "closed"]);
  });

  it("stacks the later opened drawer on top with the other one behind it", () => {
    render(tree());
    fireEvent.click(screen.getByRole("button", { name: "Playback options" }));
    fireEvent.click(screen.getByRole("button", { name: "Humanize options" }));
    expect(drawer("Humanize").dataset.depth).toBe("0");
    expect(drawer("Playback").dataset.depth).toBe("1");
  });

  it("brings the drawer behind to the front when it is pressed", () => {
    render(tree());
    fireEvent.click(screen.getByRole("button", { name: "Playback options" }));
    fireEvent.click(screen.getByRole("button", { name: "Humanize options" }));
    fireEvent.pointerDown(drawer("Playback"));
    expect(drawer("Playback").dataset.depth).toBe("0");
    expect(drawer("Humanize").dataset.depth).toBe("1");
  });

  it("closes only the top drawer on Escape, one per press", () => {
    render(tree());
    fireEvent.click(screen.getByRole("button", { name: "Playback options" }));
    fireEvent.click(screen.getByRole("button", { name: "Humanize options" }));
    fireEvent.keyDown(window, { key: "Escape" });
    expect(states()).toEqual(["open", "closed"]);
    fireEvent.keyDown(window, { key: "Escape" });
    expect(states()).toEqual(["closed", "closed"]);
  });

  it("leaves the drawers alone on Escape while a dialog is open", () => {
    render(tree());
    fireEvent.click(screen.getByRole("button", { name: "Humanize options" }));
    const overlay = document.createElement("div");
    overlay.className = "modal-overlay";
    document.body.appendChild(overlay);
    fireEvent.keyDown(window, { key: "Escape" });
    overlay.remove();
    expect(states()).toEqual(["closed", "open"]);
  });

  it("hides a closed drawer from the keyboard and from assistive tech", () => {
    render(tree());
    expect(drawer("Playback")).toHaveAttribute("aria-hidden", "true");
    expect(drawer("Playback")).toHaveAttribute("inert");
  });
});

function backToGrid() {
  while (screen.queryByRole("button", { name: "Back to presets" })) {
    fireEvent.click(screen.getByRole("button", { name: "Back to presets" }));
  }
}

describe("PlaybackTab humanize grid", () => {
  function drawer(label: string): HTMLElement {
    return document.querySelector(`.drawer[aria-label='${label}']`) as HTMLElement;
  }

  function openDrawer() {
    render(tree());
    fireEvent.click(screen.getByRole("button", { name: "Humanize options" }));
  }

  function tile(name: string): HTMLElement {
    return within(drawer("Humanize")).getByRole("button", { name: new RegExp(`^${name}`) });
  }

  function pressedTiles(): string[] {
    return [...drawer("Humanize").querySelectorAll(".humanize-grid button[aria-pressed='true']")].map(
      (el) => el.querySelector(".humanize-grid__label")?.textContent ?? "",
    );
  }

  async function openCustom() {
    fireEvent.click(tile("Custom"));
    fireEvent.click(screen.getByRole("button", { name: "Create new preset" }));
    await waitFor(() => expect(screen.getByRole("switch", { name: "Vary Timing" })).toBeTruthy());
  }

  it("opens on the grid (four tiles, no Off button), not on the settings", () => {
    openDrawer();
    expect(drawer("Humanize").querySelectorAll(".humanize-grid button")).toHaveLength(4);
    expect(within(drawer("Humanize")).queryByRole("button", { name: "Off" })).toBeNull();
    expect(document.querySelector(".playback-tab__humanize-page")).toBeNull();
    expect(screen.queryByRole("switch", { name: "Vary Timing" })).toBeNull();
  });

  it("starts with no tile pressed, since humanization is off", () => {
    openDrawer();
    expect(pressedTiles()).toEqual([]);
  });

  it("fills the whole drawer body with the grid", () => {
    openDrawer();
    const body = drawer("Humanize").querySelector(".humanize-grid-wrap") as HTMLElement;
    expect(body).not.toBeNull();
    expect(body.parentElement?.className).toContain("drawer__body");
  });

  it("picking Average presses it and turns its settings on, which Custom then shows", async () => {
    openDrawer();
    fireEvent.click(tile("Average"));
    await waitFor(() => expect(pressedTiles()).toEqual(["Average"]));
    await openCustom();
    for (const name of ["Vary Timing", "Vary Articulation", "Tempo Sway", "Hand Drift", "Mistake Chance"]) {
      expect(screen.getByRole("switch", { name }).getAttribute("aria-checked")).toBe("true");
    }
  });

  it("picking another preset moves the selection", async () => {
    openDrawer();
    fireEvent.click(tile("Noob"));
    await waitFor(() => expect(pressedTiles()).toEqual(["Noob"]));
    fireEvent.click(tile("Pro"));
    await waitFor(() => expect(pressedTiles()).toEqual(["Pro"]));
  });

  it("pressing the pressed preset again turns humanization off", async () => {
    openDrawer();
    fireEvent.click(tile("Average"));
    await waitFor(() => expect(pressedTiles()).toEqual(["Average"]));
    fireEvent.click(tile("Average"));
    await waitFor(() => expect(pressedTiles()).toEqual([]));
    await openCustom();
    for (const name of ["Vary Timing", "Vary Articulation", "Tempo Sway", "Hand Drift", "Mistake Chance"]) {
      expect(screen.getByRole("switch", { name }).getAttribute("aria-checked")).toBe("false");
    }
  });

  it("Custom opens the settings with a way back, and leaves the chosen preset alone", async () => {
    openDrawer();
    fireEvent.click(tile("Pro"));
    await waitFor(() => expect(pressedTiles()).toEqual(["Pro"]));
    await openCustom();
    expect(document.querySelector(".humanize-grid")).toBeNull();
    expect(document.querySelector(".playback-tab__humanize-page")).not.toBeNull();
    backToGrid();
    expect(document.querySelector(".playback-tab__humanize-page")).toBeNull();
    expect(pressedTiles()).toEqual(["Pro"]);
  });

  it("changing a setting in Custom makes Custom the pressed tile", async () => {
    openDrawer();
    fireEvent.click(tile("Noob"));
    await waitFor(() => expect(pressedTiles()).toEqual(["Noob"]));
    await openCustom();
    fireEvent.click(screen.getByRole("switch", { name: "Hand Drift" }));
    backToGrid();
    expect(pressedTiles()).toEqual(["Custom"]);
  });

  it("labels the way back \"Back to presets\" in its visible text", async () => {
    openDrawer();
    await openCustom();
    const back = screen.getByRole("button", { name: "Back to presets" });
    expect(back.textContent).toBe("Back to presets");
    expect(back.hasAttribute("aria-label")).toBe(false);
  });

  it("Custom opens the saved presets list, with Back to presets and Create new preset at the top", async () => {
    openDrawer();
    fireEvent.click(tile("Noob"));
    await waitFor(() => expect(pressedTiles()).toEqual(["Noob"]));
    fireEvent.click(tile("Custom"));
    expect(document.querySelector(".humanize-grid")).toBeNull();
    expect(screen.queryByRole("switch", { name: "Vary Timing" })).toBeNull();
    expect(screen.getByText("No saved presets yet.")).toBeTruthy();
    const top = [...document.querySelectorAll(".humanize-saved__top button")].map((b) => b.textContent);
    expect(top).toEqual(["Back to presets", "Create new preset"]);
    fireEvent.click(screen.getByRole("button", { name: "Back to presets" }));
    expect(pressedTiles()).toEqual(["Noob"]);
  });

  it("has no Saved presets row on the grid", () => {
    openDrawer();
    expect(screen.queryByRole("button", { name: "Saved presets" })).toBeNull();
  });

  it("Create new preset opens the custom controls, and Back to presets there returns to the list", async () => {
    openDrawer();
    fireEvent.click(tile("Custom"));
    fireEvent.click(screen.getByRole("button", { name: "Create new preset" }));
    await waitFor(() => expect(screen.getByRole("switch", { name: "Vary Timing" })).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: "Back to presets" }));
    expect(screen.getByText("No saved presets yet.")).toBeTruthy();
    expect(document.querySelector(".humanize-grid")).toBeNull();
  });

  it("Save as preset on the controls asks for a name, saves, lists it, and presses Custom on the grid", async () => {
    openDrawer();
    fireEvent.click(tile("Average"));
    await waitFor(() => expect(pressedTiles()).toEqual(["Average"]));
    await openCustom();
    fireEvent.click(screen.getByRole("switch", { name: "Hand Drift" }));
    fireEvent.click(screen.getByRole("button", { name: "Save as preset" }));
    fireEvent.change(document.querySelector(".save-dialog input") as HTMLInputElement, { target: { value: "Mine" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    fireEvent.click(screen.getByRole("button", { name: "Back to presets" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Mine" })).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: "Back to presets" }));
    expect(pressedTiles()).toEqual(["Custom"]);
  });

  it("applies a saved preset from the list and deletes it", async () => {
    openDrawer();
    fireEvent.click(tile("Pro"));
    await waitFor(() => expect(pressedTiles()).toEqual(["Pro"]));
    await openCustom();
    fireEvent.click(screen.getByRole("switch", { name: "Hand Drift" }));
    fireEvent.click(screen.getByRole("button", { name: "Save as preset" }));
    fireEvent.change(document.querySelector(".save-dialog input") as HTMLInputElement, { target: { value: "Keep" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    backToGrid();
    fireEvent.click(tile("Noob"));
    await waitFor(() => expect(pressedTiles()).toEqual(["Noob"]));
    fireEvent.click(tile("Custom"));
    fireEvent.click(screen.getByRole("button", { name: "Keep" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Keep" }).getAttribute("aria-pressed")).toBe("true"));
    fireEvent.click(screen.getByRole("button", { name: "Delete Keep" }));
    await waitFor(() => expect(screen.getByText("No saved presets yet.")).toBeTruthy());
  });

  it("refuses a name that is already used and keeps the dialog open", async () => {
    openDrawer();
    await openCustom();
    fireEvent.click(screen.getByRole("button", { name: "Save as preset" }));
    fireEvent.change(document.querySelector(".save-dialog input") as HTMLInputElement, { target: { value: "Pro" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(screen.getByText("That name is already used.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByRole("switch", { name: "Vary Timing" })).toBeTruthy();
  });

  it("shows no presets card inside Custom", async () => {
    openDrawer();
    await openCustom();
    expect(screen.queryByRole("button", { name: "New preset" })).toBeNull();
  });
});

describe("PlaybackTab Pedal drawer", () => {
  function drawer(name: string): HTMLElement {
    return document.querySelector(`.drawer[aria-label="${name}"]`) as HTMLElement;
  }

  it("sits right after the Playback drawer and before Humanize", () => {
    render(tree());
    const order = [...document.querySelectorAll(".drawer")].map((d) => d.getAttribute("aria-label"));
    expect(order).toEqual(["Parts", "Playback", "Pedal", "Humanize"]);
  });

  it("has a toggle right after the Playback toggle", () => {
    render(tree());
    const names = [...document.querySelectorAll(".drawer-toggle")].map((b) => b.getAttribute("aria-label"));
    expect(names).toEqual(["Playback options", "Pedal options", "Humanize options"]);
  });

  it("opens from its toggle and closes from its close button", () => {
    render(tree());
    expect(drawer("Pedal").getAttribute("data-state")).toBe("closed");
    fireEvent.click(screen.getByRole("button", { name: "Pedal options" }));
    expect(drawer("Pedal").getAttribute("data-state")).toBe("open");
    fireEvent.click(within(drawer("Pedal")).getByRole("button", { name: "Close Pedal" }));
    expect(drawer("Pedal").getAttribute("data-state")).toBe("closed");
  });

  it("holds the pedal settings and the thresholds, and the Playback drawer no longer does", async () => {
    render(tree());
    fireEvent.click(screen.getByRole("button", { name: "Playback options" }));
    fireEvent.click(screen.getByRole("button", { name: "Pedal options" }));
    const pedal = drawer("Pedal");
    await within(pedal).findByRole("group", { name: "Pedal" });
    expect(within(pedal).queryByText("Pedal Style")).toBeNull();
    expect(within(pedal).getByRole("switch", { name: "Generate Pedal Events Before Humanizing" })).toBeTruthy();
    expect(within(pedal).getByRole("switch", { name: "Release Spacebar at Start" })).toBeTruthy();
    expect(within(pedal).getByText("PEDAL AI THRESHOLDS")).toBeTruthy();
    const playback = drawer("Playback");
    expect(within(playback).queryByText("Pedal Style")).toBeNull();
    expect(within(playback).queryByRole("switch", { name: "Release Spacebar at Start" })).toBeNull();
    expect(within(playback).queryByText("PEDAL AI THRESHOLDS")).toBeNull();
    expect(within(playback).getByText("Transpose")).toBeTruthy();
  });

  function pedalPage(): HTMLElement {
    return document.querySelector(".playback-tab__pedal-page") as HTMLElement;
  }

  function tile(label: string): HTMLElement {
    return within(screen.getByRole("group", { name: "Pedal" })).getByRole("button", { name: new RegExp(`^${label}`) });
  }

  function pressedTiles(): string[] {
    return [...screen.getByRole("group", { name: "Pedal" }).querySelectorAll("button[aria-pressed=true]")].map(
      (b) => b.querySelector(".humanize-grid__label")?.textContent ?? "",
    );
  }

  const BEFORE = "Generate Pedal Events Before Humanizing";
  const SPACEBAR = "Release Spacebar at Start";

  function openPedal() {
    fireEvent.click(screen.getByRole("button", { name: "Playback options" }));
    fireEvent.click(screen.getByRole("button", { name: "Pedal options" }));
  }

  function StyleProbe() {
    const { config, updateConfig } = usePlaybackConfig();
    return (
      <>
        <span data-testid="style">{config.pedal_style}</span>
        <button onClick={() => updateConfig({ pedal_style: "rhythmic" })}>Set rhythmic</button>
        <button onClick={() => updateConfig({ pedal_style: "legato" })}>Set legato</button>
      </>
    );
  }

  function treeWithStyleProbe() {
    return (
      <LogProvider>
        <AppSettingsProvider>
          <PlaybackConfigProvider>
            <StyleProbe />
            <DrawerHarness>
              <PlaybackTab />
            </DrawerHarness>
          </PlaybackConfigProvider>
        </AppSettingsProvider>
      </LogProvider>
    );
  }

  it("opens on the tile grid, with PedalAI and Adaptive and no Off tile, above the other controls", async () => {
    render(tree());
    openPedal();
    await screen.findByRole("group", { name: "Pedal" });
    expect(pedalPage().firstElementChild?.getAttribute("aria-label")).toBe("Pedal");
    const labels = [...screen.getByRole("group", { name: "Pedal" }).querySelectorAll(".humanize-grid__label")].map((l) => l.textContent);
    expect(labels).toEqual(["PedalAI", "Adaptive"]);
    expect(pressedTiles()).toEqual(["PedalAI"]);
  });

  it("draws PedalAI and Adaptive as two tiles in one line", async () => {
    render(tree());
    openPedal();
    const group = await screen.findByRole("group", { name: "Pedal" });
    expect(group.querySelector(".humanize-grid__row")).toBeNull();
    const line = group.querySelector(".humanize-grid__line") as HTMLElement;
    expect(line.children).toHaveLength(2);
    expect([...line.children].every((child) => child.classList.contains("humanize-grid__tile"))).toBe(true);
  });

  function switchOf(name: string): HTMLElement {
    return within(pedalPage()).getByRole("switch", { name });
  }

  function thresholdsCard(): HTMLElement {
    return within(pedalPage()).getByText("PEDAL AI THRESHOLDS").closest(".pedal-section") as HTMLElement;
  }

  function generateDisabled(): boolean {
    return (within(thresholdsCard()).getByText("Generate pedal events") as HTMLButtonElement).disabled;
  }

  it("shows every option expanded, with no accordion toggle or summary anywhere on the page", async () => {
    engine.hasCompiledNotes = true;
    render(tree());
    openPedal();
    await screen.findByRole("group", { name: "Pedal" });
    const titles = [...pedalPage().querySelectorAll(".pedal-section__title")].map((title) => title.textContent);
    expect(titles).toEqual(["PEDAL", "PEDAL AI THRESHOLDS"]);
    expect(within(pedalPage()).queryByRole("button", { name: /^PEDAL/ })).toBeNull();
    expect(pedalPage().querySelector(".card__toggle, .card__summary")).toBeNull();
    expect(switchOf(BEFORE)).toBeTruthy();
    expect(switchOf(SPACEBAR)).toBeTruthy();
    expect(within(thresholdsCard()).getByText("Generate pedal events")).toBeTruthy();
    expect(pedalPage().querySelector(".card, .info-tip")).toBeNull();
    expect(within(pedalPage()).queryByTitle("Reset")).toBeNull();
    expect(within(pedalPage()).getByRole("button", { name: "Generate pedal events" })).toBeTruthy();
  });

  it("puts Generate pedal events alone on its own row", async () => {
    render(tree());
    openPedal();
    await screen.findByRole("group", { name: "Pedal" });
    const button = within(pedalPage()).getByRole("button", { name: "Generate pedal events" });
    expect(button.className).toContain("pedal-generate");
    expect(button.parentElement?.className).toContain("pedal-thresholds__generate");
    expect(button.parentElement?.children).toHaveLength(1);
  });

  it("explains a disabled Generate pedal events (no song yet) and hides it with the hint once the pedal is off", async () => {
    engine.hasCompiledNotes = false;
    render(tree());
    openPedal();
    await screen.findByRole("group", { name: "Pedal" });
    expect(within(pedalPage()).getByText("Load a song first.")).toBeTruthy();
    fireEvent.click(tile("PedalAI"));
    await waitFor(() => expect(within(pedalPage()).queryByText("Generate pedal events")).toBeNull());
    expect(within(pedalPage()).queryByText("Load a song first.")).toBeNull();
    engine.hasCompiledNotes = true;
  });

  it("enables the options for PedalAI and Adaptive, and shows generate only for PedalAI", async () => {
    engine.hasCompiledNotes = true;
    render(tree());
    openPedal();
    await screen.findByRole("group", { name: "Pedal" });
    for (const label of ["Adaptive", "PedalAI"]) {
      fireEvent.click(tile(label));
      await waitFor(() => expect(pressedTiles()).toEqual([label]));
      expect(switchOf(BEFORE)).not.toBeDisabled();
      expect(switchOf(SPACEBAR)).not.toBeDisabled();
      expect(within(pedalPage()).queryByText("PEDAL AI THRESHOLDS") !== null).toBe(label === "PedalAI");
    }
    expect(generateDisabled()).toBe(false);
  });

  it("keeps the options visible but disabled once the pressed tile turns the pedal off, and enables them again with a tile", async () => {
    engine.hasCompiledNotes = true;
    render(treeWithStyleProbe());
    openPedal();
    await screen.findByRole("group", { name: "Pedal" });
    fireEvent.click(tile("PedalAI"));
    await waitFor(() => expect(pressedTiles()).toEqual([]));
    expect(screen.getByTestId("style").textContent).toBe("none");
    expect(switchOf(BEFORE)).toBeDisabled();
    expect(switchOf(SPACEBAR)).toBeDisabled();
    expect(within(pedalPage()).queryByText("PEDAL AI THRESHOLDS")).toBeNull();
    fireEvent.click(tile("Adaptive"));
    await waitFor(() => expect(screen.getByTestId("style").textContent).toBe("hybrid"));
    expect(switchOf(BEFORE)).not.toBeDisabled();
    expect(within(pedalPage()).queryByText("PEDAL AI THRESHOLDS")).toBeNull();
  });

  it.each([
    ["Set rhythmic", "rhythmic"],
    ["Set legato", "legato"],
  ])("keeps a deprecated style (%s): no tile pressed, toggles enabled, thresholds hidden, nothing rewritten", async (button, style) => {
    engine.hasCompiledNotes = true;
    render(treeWithStyleProbe());
    openPedal();
    await screen.findByRole("group", { name: "Pedal" });
    fireEvent.click(screen.getByRole("button", { name: button }));
    await waitFor(() => expect(screen.getByTestId("style").textContent).toBe(style));
    expect(pressedTiles()).toEqual([]);
    expect(switchOf(BEFORE)).not.toBeDisabled();
    expect(switchOf(SPACEBAR)).not.toBeDisabled();
    expect(within(pedalPage()).queryByText("PEDAL AI THRESHOLDS")).toBeNull();
    expect(screen.getByTestId("style").textContent).toBe(style);
    fireEvent.click(tile("PedalAI"));
    await waitFor(() => expect(screen.getByTestId("style").textContent).toBe("ai"));
    expect(pressedTiles()).toEqual(["PedalAI"]);
  });
});
