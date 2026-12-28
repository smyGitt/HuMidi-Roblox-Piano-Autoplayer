import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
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
    song_id: `id-${songName}`,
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
          <PlaybackTab />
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
      expect(document.querySelector(".folder-tile img")?.getAttribute("src")).toBe("data:image/png;base64,AAA"),
    );
    expect(document.querySelectorAll(".folder-tile__placeholder")).toHaveLength(1);
  });

  it("still shows the folders when the thumbnails cannot be read", async () => {
    tauriMocks.getSongThumbnails.mockRejectedValue("no library");
    tauriMocks.listSaves.mockResolvedValue([saveSummary("one", "a.mid")]);
    render(tree());
    await waitFor(() => expect(document.querySelectorAll(".folder-tile__placeholder")).toHaveLength(1));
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
    expect(document.querySelectorAll(".save-card").length).toBe(2);
    expect(screen.queryByText("three")).toBeNull();

    fireEvent.click(screen.getByTitle("Back to folders"));
    fireEvent.click(screen.getByTitle("All saves"));
    await waitFor(() => expect(document.querySelectorAll(".load-save-dialog__group .btn--item").length).toBe(3));
  });

  it("shows every save when there are fewer than the limit", async () => {
    tauriMocks.listSaves.mockResolvedValue([saveSummary("one", "a.mid"), saveSummary("two", "a.mid")]);
    render(tree());
    await openFolder("a.mid", 2);
    expect(document.querySelectorAll(".save-card").length).toBe(2);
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
          <PlaybackTab />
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
    fireEvent.click(screen.getByText("first"));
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
    fireEvent.click(screen.getByRole("button", { name: "Load" }));
    expect(engine.resumeSave).toHaveBeenCalledWith(SAVE_PATH, "first");
    await waitFor(() => expect(screen.getByTestId("tempo").textContent).toBe(String(SAVED_TEMPO)));
    expect(document.querySelector(".load-save-dialog")).toBeNull();
  });

  it("with the global settings option on, Load keeps the current tempo", async () => {
    tauriMocks.loadAppConfig.mockResolvedValue({ use_global_settings: true });
    await expandRow();
    fireEvent.click(screen.getByRole("button", { name: "Load" }));
    await waitFor(() => expect(engine.loadSaveWithCurrentSettings).toHaveBeenCalledWith(SAVE_PATH, "first"));
    expect(engine.resumeSave).not.toHaveBeenCalled();
    expect(screen.getByTestId("tempo").textContent).toBe(String(START_TEMPO));
  });

  it("Load and Edit opens the save for editing", async () => {
    await expandRow();
    fireEvent.click(screen.getByRole("button", { name: "Load and Edit" }));
    expect(engine.loadSaveForEditing).toHaveBeenCalledWith(SAVE_PATH, "first");
  });

  it("Rename renames the save file and refreshes the list", async () => {
    await expandRow();
    const ask = vi.spyOn(window, "prompt").mockReturnValue("second");
    fireEvent.click(screen.getByRole("button", { name: "Rename" }));
    ask.mockRestore();
    await waitFor(() => expect(tauriMocks.renameSave).toHaveBeenCalledWith(SAVE_PATH, "second"));
    await waitFor(() => expect(tauriMocks.listSaves).toHaveBeenCalledTimes(2));
  });

  it("Delete removes the save file and refreshes the list", async () => {
    await expandRow();
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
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

  it("a folder made from saves can load its MIDI once the library knows the path", async () => {
    tauriMocks.listSaves.mockResolvedValue([saveSummary("first", "a.mid")]);
    tauriMocks.listSongFolders.mockResolvedValue([{ song_id: "id-a.mid", name: "a.mid", midi_path: MIDI }]);
    render(tree());
    await openFolder("a.mid", 1);
    fireEvent.click(screen.getByRole("button", { name: "Load MIDI" }));
    expect(engine.loadFile).toHaveBeenCalledWith(MIDI, "Etude.mid");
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
    fireEvent.click(await screen.findByRole("button", { name: "PEDAL AI THRESHOLDS" }));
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

describe("PlaybackTab humanize presets", () => {
  async function openHumanize() {
    render(tree());
    fireEvent.click(screen.getByText("Humanize"));
    await waitFor(() => expect(screen.getByRole("switch", { name: "Vary Timing" })).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: "HANDS & IMPERFECTION" }));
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
  function isOpen(title: string): boolean {
    return screen.getByRole("button", { name: title }).getAttribute("aria-expanded") === "true";
  }

  function summaryOf(title: string): string | undefined {
    const row = screen.getByRole("button", { name: title }).closest(".card__title-row") as HTMLElement;
    return row.querySelector(".card__summary")?.textContent ?? undefined;
  }

  function titles(page: string): (string | null)[] {
    return [...document.querySelectorAll(`${page} .card__title`)].map((t) => t.textContent);
  }

  async function openSubTab(name: string, section: string) {
    render(tree());
    fireEvent.click(screen.getByText(name));
    await screen.findByRole("button", { name: section });
  }

  it("stacks Tempo and Performance open above Options and Pedal AI collapsed", async () => {
    await openSubTab("Playback", "TEMPO");
    expect(titles(".playback-tab__playback-page")).toEqual(["TEMPO", "PERFORMANCE", "OPTIONS", "PEDAL AI THRESHOLDS"]);
    expect(["TEMPO", "PERFORMANCE", "OPTIONS", "PEDAL AI THRESHOLDS"].map(isOpen)).toEqual([true, true, false, false]);
  });

  it("summarizes the collapsed Playback sections in one line", async () => {
    engine.hasCompiledPedal = false;
    await openSubTab("Playback", "OPTIONS");
    expect(summaryOf("OPTIONS")).toBe("Countdown");
    expect(summaryOf("PEDAL AI THRESHOLDS")).toBe("Not generated");
  });

  it("summarizes Tempo and Performance once they are collapsed", async () => {
    await openSubTab("Playback", "TEMPO");
    fireEvent.click(screen.getByRole("button", { name: "TEMPO" }));
    fireEvent.click(screen.getByRole("button", { name: "PERFORMANCE" }));
    expect(summaryOf("TEMPO")).toBe("100%, 120 BPM");
    expect(summaryOf("PERFORMANCE")).toBe("PedalAI, 0 st");
  });

  it("keeps Presets and the master switches fixed, Timing & Feel open and Hands & Imperfection collapsed", async () => {
    await openSubTab("Humanize", "TIMING & FEEL");
    expect(screen.queryByRole("button", { name: "PRESETS" })).toBeNull();
    expect(screen.queryByRole("button", { name: "GENERAL SETTINGS" })).toBeNull();
    for (const name of ["Humanize all", "Simulate Hands", "Chord Roll"]) {
      expect(screen.getByRole("switch", { name })).toBeTruthy();
    }
    expect(isOpen("TIMING & FEEL")).toBe(true);
    expect(isOpen("HANDS & IMPERFECTION")).toBe(false);
    expect(screen.queryByRole("switch", { name: "Hand Drift" })).toBeNull();
  });

  it("counts what is on in the collapsed Hands & Imperfection section", async () => {
    await openSubTab("Humanize", "HANDS & IMPERFECTION");
    expect(summaryOf("HANDS & IMPERFECTION")).toBe("0 on");
    fireEvent.click(screen.getByRole("switch", { name: "Humanize all" }));
    await waitFor(() => expect(summaryOf("HANDS & IMPERFECTION")).toBe("2 on"));
  });

  it("counts what is on in Timing & Feel once it is collapsed", async () => {
    await openSubTab("Humanize", "TIMING & FEEL");
    fireEvent.click(screen.getByRole("switch", { name: "Tempo Sway" }));
    fireEvent.click(screen.getByRole("button", { name: "TIMING & FEEL" }));
    await waitFor(() => expect(summaryOf("TIMING & FEEL")).toBe("1 on"));
  });
});
