import { CopySimpleIcon, FloppyDiskIcon } from "@phosphor-icons/react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TranslatorTab } from "./TranslatorTab";

const tauriMocks = vi.hoisted(() => ({
  isTauri: vi.fn(() => false),
  notesToSheet: vi.fn<() => Promise<string>>(),
  translateSheetToNotes: vi.fn<(text: string, bpm: number, use88: boolean) => Promise<unknown[]>>(),
  writeTextFile: vi.fn<(path: string, contents: string) => Promise<void>>(),
  setSongThumbnail: vi.fn<(id: string, url: string) => Promise<string | null>>(() => Promise.resolve(null)),
  createTextSheetSong: vi.fn<(name: string, text: string, bpm: number) => Promise<{ song_id: string; name: string }>>(),
}));
const logMocks = vi.hoisted(() => ({ appendLog: vi.fn() }));
const dialogMocks = vi.hoisted(() => ({ save: vi.fn<(options: unknown) => Promise<string | null>>() }));
const engineMock = vi.hoisted(() => ({
  fileName: "",
  finalNotes: [] as unknown[],
  tempoEvents: [],
  timeSignatures: [],
  loadTranslatedSheet: vi.fn<(text: string, bpm: number) => Promise<void>>(() => Promise.resolve()),
  play: vi.fn(),
  setSheetSongId: vi.fn(),
  refreshLibrary: vi.fn(),
}));

vi.mock("../../lib/tauri", () => ({
  isTauri: tauriMocks.isTauri,
  loadAppConfig: vi.fn(() => Promise.resolve({})),
  saveAppConfig: vi.fn(() => Promise.resolve()),
  translateSheetToNotes: tauriMocks.translateSheetToNotes,
  notesToSheet: tauriMocks.notesToSheet,
  writeTextFile: tauriMocks.writeTextFile,
  createTextSheetSong: tauriMocks.createTextSheetSong,
  setSongThumbnailFromPngDataUrl: tauriMocks.setSongThumbnail,
}));

vi.mock("@tauri-apps/plugin-dialog", () => dialogMocks);

vi.mock("../../state/PlaybackConfigContext", () => ({
  usePlaybackConfig: () => ({ config: { use_88_key_layout: false } }),
}));

vi.mock("../../state/PlaybackEngineContext", () => ({
  usePlaybackEngine: () => engineMock,
}));

vi.mock("../../state/LogContext", () => ({
  useLog: () => ({ appendLog: logMocks.appendLog }),
  useOptionalLog: () => null,
}));

const SHEET = "t y u\n[tu] p";

function header(): HTMLElement {
  return document.querySelector(".tab-page__header") as HTMLElement;
}

function workspace(): HTMLElement {
  return document.querySelector(".translator-tab__workspace") as HTMLElement;
}

function openExport() {
  fireEvent.click(screen.getByText("Export"));
}

beforeEach(() => {
  tauriMocks.isTauri.mockReturnValue(false);
  tauriMocks.notesToSheet.mockReset().mockResolvedValue(SHEET);
  tauriMocks.writeTextFile.mockReset().mockResolvedValue(undefined);
  dialogMocks.save.mockReset().mockResolvedValue("/home/me/song.txt");
  logMocks.appendLog.mockReset();
  engineMock.fileName = "";
  engineMock.finalNotes = [];
});

describe("TranslatorTab format dropdown", () => {
  it("is not in the header next to the Import and Export tabs", () => {
    render(<TranslatorTab />);
    expect(header().querySelector("select")).toBeNull();
  });

  it("is in the bottom button bar of the Import page", () => {
    render(<TranslatorTab />);
    const select = workspace().querySelector("select") as HTMLSelectElement;
    expect(select).not.toBeNull();
    expect(select.value).toBe("Virtual Piano");
    expect(workspace().lastElementChild?.contains(select)).toBe(true);
    expect(workspace().lastElementChild?.className).toContain("translator-tab__action-bar");
    expect(workspace().lastElementChild?.firstElementChild?.contains(select)).toBe(true);
  });

  it("is in the bottom button bar of the Export page too", () => {
    render(<TranslatorTab />);
    openExport();
    const select = workspace().querySelector("select") as HTMLSelectElement;
    expect(select).not.toBeNull();
    expect(select.value).toBe("Virtual Piano");
    expect(workspace().lastElementChild?.contains(select)).toBe(true);
    expect(workspace().lastElementChild?.className).toBe("translator-tab__action-bar");
    expect(workspace().lastElementChild?.firstElementChild?.contains(select)).toBe(true);
    expect(header().querySelector("select")).toBeNull();
  });

  it("has exactly one dropdown on each page", () => {
    render(<TranslatorTab />);
    expect(document.querySelectorAll("select")).toHaveLength(1);
    openExport();
    expect(document.querySelectorAll("select")).toHaveLength(1);
  });
});

describe("TranslatorTab preview", () => {
  it("has no Preview card on the Import page", () => {
    render(<TranslatorTab />);
    expect(screen.queryByText("Preview")).toBeNull();
    expect(screen.queryByText("Not built yet.")).toBeNull();
  });

  it("has no Source card on the Import page, just the sheet text box", () => {
    render(<TranslatorTab />);
    expect(document.querySelectorAll(".card")).toHaveLength(0);
    expect(screen.queryByText("Source")).toBeNull();
    expect(workspace().querySelector("textarea")?.getAttribute("placeholder")).toBe("Paste a sheet here...");
    expect(workspace().querySelector(".playback-tab__two-col")).toBeNull();
  });

  it("has no Source card on the Export page", () => {
    render(<TranslatorTab />);
    openExport();
    expect(screen.queryByText("Source")).toBeNull();
    expect(workspace().querySelector(".playback-tab__two-col")).toBeNull();
  });
});

describe("TranslatorTab full-screen text box", () => {
  it("has the sheet text box and then the buttons, nothing else, on the Import page", () => {
    render(<TranslatorTab />);
    const children = [...workspace().children].map((child) => child.className.split(" ")[0] || child.tagName);
    expect(children).toEqual(["field", "translator-tab__action-bar"]);
    expect(workspace().lastElementChild?.className).toContain("translator-tab__action-bar");
    expect(workspace().lastElementChild?.textContent).toContain("Submit");
    expect(workspace().lastElementChild?.textContent).not.toContain("Play");
  });

  it("has a read-only output text box and then the buttons on the Export page, no cards", () => {
    render(<TranslatorTab />);
    openExport();
    expect(document.querySelectorAll(".card")).toHaveLength(0);
    const children = [...workspace().children].map((child) => child.className.split(" ")[0] || child.tagName);
    expect(children).toEqual(["field", "translator-tab__action-bar"]);
    expect((workspace().querySelector("textarea") as HTMLTextAreaElement).readOnly).toBe(true);
    const bar = workspace().lastElementChild as HTMLElement;
    expect(bar.textContent).toContain("Generate Sheet");
    expect(bar.querySelector("button[aria-label='Copy']")).not.toBeNull();
  });

  it("shows the export status in the button bar, not above the text box", async () => {
    render(<TranslatorTab />);
    openExport();
    fireEvent.click(screen.getByText("Generate Sheet"));
    const status = await screen.findByText("Not available outside the desktop app.");
    expect(status.closest(".translator-tab__action-bar")).not.toBeNull();
  });
});

describe("TranslatorTab Submit position", () => {
  it("groups Submit and Save together, to the right of the format, BPM and Humanize group", () => {
    render(<TranslatorTab />);
    const groups = [...(workspace().lastElementChild as HTMLElement).children] as HTMLElement[];
    expect(groups.map((group) => group.className)).toEqual(["translator-tab__group", "translator-tab__group"]);
    expect(groups[0].querySelector("select")).not.toBeNull();
    expect(groups[0].querySelector("input[type='number']")).not.toBeNull();
    expect(groups[0].querySelector("[role='switch']")).not.toBeNull();
    expect(groups[1].children).toHaveLength(2);
    expect(groups[1].firstElementChild).toBe(screen.getByText("Submit"));
    expect(groups[1].lastElementChild).toBe(screen.getByLabelText("Save sheet"));
  });

  it("has no Play Sheet button", () => {
    render(<TranslatorTab />);
    expect(screen.queryByText("Play Sheet")).toBeNull();
  });
});

describe("TranslatorTab Submit", () => {
  function submitText(value: string) {
    fireEvent.change(workspace().querySelector("textarea") as HTMLTextAreaElement, { target: { value } });
  }

  beforeEach(() => {
    engineMock.loadTranslatedSheet.mockClear();
    engineMock.play.mockClear();
    tauriMocks.translateSheetToNotes.mockReset();
  });

  it("is disabled until there is sheet text", () => {
    render(<TranslatorTab />);
    expect((screen.getByText("Submit") as HTMLButtonElement).disabled).toBe(true);
    submitText("   ");
    expect((screen.getByText("Submit") as HTMLButtonElement).disabled).toBe(true);
    submitText("t y u");
    expect((screen.getByText("Submit") as HTMLButtonElement).disabled).toBe(false);
  });

  it("loads the sheet into the engine at the chosen BPM and never plays it", async () => {
    tauriMocks.isTauri.mockReturnValue(true);
    tauriMocks.translateSheetToNotes.mockResolvedValue([{}, {}, {}]);
    render(<TranslatorTab />);
    submitText("t y u");
    fireEvent.click(screen.getByText("Submit"));
    await waitFor(() => expect(engineMock.loadTranslatedSheet).toHaveBeenCalledWith("t y u", 120));
    expect(engineMock.play).not.toHaveBeenCalled();
    expect(logMocks.appendLog).toHaveBeenCalledWith("Translated sheet: 3 notes successful");
  });

  it("logs the failure and loads nothing when the sheet cannot be translated", async () => {
    tauriMocks.isTauri.mockReturnValue(true);
    tauriMocks.translateSheetToNotes.mockRejectedValue("bad sheet");
    render(<TranslatorTab />);
    submitText("~~~");
    fireEvent.click(screen.getByText("Submit"));
    await waitFor(() => expect(logMocks.appendLog).toHaveBeenCalledWith("Failed to translate sheet: bad sheet"));
    expect(engineMock.loadTranslatedSheet).not.toHaveBeenCalled();
  });

  it("does nothing outside the desktop app", () => {
    render(<TranslatorTab />);
    submitText("t y u");
    fireEvent.click(screen.getByText("Submit"));
    expect(tauriMocks.translateSheetToNotes).not.toHaveBeenCalled();
    expect(engineMock.loadTranslatedSheet).not.toHaveBeenCalled();
  });
});

describe("TranslatorTab export without a song", () => {
  it("asks the user to load a MIDI file first", async () => {
    tauriMocks.isTauri.mockReturnValue(true);
    render(<TranslatorTab />);
    openExport();
    fireEvent.click(screen.getByText("Generate Sheet"));
    expect(await screen.findByText("Please load a MIDI file first")).toBeTruthy();
    expect(screen.queryByText("Load and compile a MIDI file on the Playback tab first.")).toBeNull();
  });
});

describe("TranslatorTab copy button", () => {
  function pathsOf(html: string): string[] {
    return [...html.matchAll(/ d="([^"]+)"/g)].map((match) => match[1]);
  }

  it("is an icon-only button with the filled copy icon", () => {
    render(<TranslatorTab />);
    openExport();
    const copy = screen.getByLabelText("Copy") as HTMLElement;
    expect(copy.textContent).toBe("");
    const expected = render(<CopySimpleIcon weight="fill" />);
    expect(pathsOf(copy.innerHTML)).toEqual(pathsOf(expected.container.innerHTML));
    expect(screen.queryByText("Copy")).toBeNull();
  });
});

describe("TranslatorTab save button", () => {
  async function generateSheet() {
    tauriMocks.isTauri.mockReturnValue(true);
    engineMock.fileName = "song.mid";
    engineMock.finalNotes = [{}];
    render(<TranslatorTab />);
    openExport();
    fireEvent.click(screen.getByText("Generate Sheet"));
    await waitFor(() => expect((document.querySelector("textarea") as HTMLTextAreaElement).value).toBe(SHEET));
  }

  function pathsOf(html: string): string[] {
    return [...html.matchAll(/ d="([^"]+)"/g)].map((match) => match[1]);
  }

  it("is an icon-only button with the filled floppy disk icon, after Copy in the button bar", () => {
    render(<TranslatorTab />);
    openExport();
    const save = screen.getByLabelText("Save sheet") as HTMLElement;
    expect(save.textContent).toBe("");
    const expected = render(<FloppyDiskIcon weight="fill" />);
    expect(pathsOf(save.innerHTML)).toEqual(pathsOf(expected.container.innerHTML));
    const buttons = [...(workspace().lastElementChild as HTMLElement).querySelectorAll("button")];
    expect(buttons.indexOf(save as HTMLButtonElement)).toBe(buttons.indexOf(screen.getByLabelText("Copy") as HTMLButtonElement) + 1);
  });

  it("is disabled until a sheet has been generated", async () => {
    render(<TranslatorTab />);
    openExport();
    expect((screen.getByLabelText("Save sheet") as HTMLButtonElement).disabled).toBe(true);
  });

  it("asks where to save, suggesting the song name with .txt, and writes the sheet there", async () => {
    await generateSheet();
    expect((screen.getByLabelText("Save sheet") as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(screen.getByLabelText("Save sheet"));
    await waitFor(() => expect(tauriMocks.writeTextFile).toHaveBeenCalledWith("/home/me/song.txt", SHEET));
    expect(dialogMocks.save).toHaveBeenCalledWith({
      defaultPath: "song.txt",
      filters: [{ name: "Text", extensions: ["txt"] }],
    });
    expect(await screen.findByText("Saved to /home/me/song.txt")).toBeTruthy();
  });

  it("suggests sheet.txt when the song has no name", async () => {
    await generateSheet();
    engineMock.fileName = "";
    fireEvent.click(screen.getByLabelText("Save sheet"));
    await waitFor(() => expect(dialogMocks.save).toHaveBeenCalled());
    expect(dialogMocks.save).toHaveBeenCalledWith(expect.objectContaining({ defaultPath: "sheet.txt" }));
  });

  it("only strips a real .mid or .midi ending from the song name", async () => {
    await generateSheet();
    for (const [name, expected] of [
      ["tune.MIDI", "tune.txt"],
      ["tune.midi", "tune.txt"],
      ["amid", "amid.txt"],
      ["notes.mid.bak", "notes.mid.bak.txt"],
    ]) {
      engineMock.fileName = name;
      dialogMocks.save.mockClear();
      fireEvent.click(screen.getByLabelText("Save sheet"));
      await waitFor(() => expect(dialogMocks.save).toHaveBeenCalled());
      expect(dialogMocks.save).toHaveBeenCalledWith(expect.objectContaining({ defaultPath: expected }));
    }
  });

  it("writes nothing when the user cancels the dialog", async () => {
    await generateSheet();
    dialogMocks.save.mockResolvedValue(null);
    fireEvent.click(screen.getByLabelText("Save sheet"));
    await waitFor(() => expect(dialogMocks.save).toHaveBeenCalled());
    expect(tauriMocks.writeTextFile).not.toHaveBeenCalled();
    expect(screen.queryByText(/^Saved to/)).toBeNull();
  });

  it("shows the error when the file cannot be written", async () => {
    await generateSheet();
    tauriMocks.writeTextFile.mockRejectedValue("Permission denied (os error 13)");
    fireEvent.click(screen.getByLabelText("Save sheet"));
    expect(await screen.findByText("Failed to save: Permission denied (os error 13)")).toBeTruthy();
  });
});

describe("TranslatorTab import save button", () => {
  const IMPORT_SHEET = "q w e r\n[tu] p";

  function typeSheet(text: string) {
    fireEvent.change(screen.getByPlaceholderText("Paste a sheet here..."), { target: { value: text } });
  }

  function save(): HTMLButtonElement {
    return screen.getByLabelText("Save sheet") as HTMLButtonElement;
  }

  function pathsOf(html: string): string[] {
    return [...html.matchAll(/ d="([^"]+)"/g)].map((match) => match[1]);
  }

  it("is an icon-only filled floppy disk button immediately to the right of Submit, in the same group", () => {
    render(<TranslatorTab />);
    expect(save().textContent).toBe("");
    const expected = render(<FloppyDiskIcon weight="fill" />);
    expect(pathsOf(save().innerHTML)).toEqual(pathsOf(expected.container.innerHTML));
    expect(save().title).toBe("Save sheet");
    expect(save().previousElementSibling).toBe(screen.getByText("Submit"));
  });

  it("is disabled until there is sheet text, like Submit", () => {
    render(<TranslatorTab />);
    expect(save().disabled).toBe(true);
    typeSheet("   ");
    expect(save().disabled).toBe(true);
    typeSheet(IMPORT_SHEET);
    expect(save().disabled).toBe(false);
  });

  it("asks where to save, suggesting the song name with .txt, and writes the pasted sheet there", async () => {
    engineMock.fileName = "song.mid";
    render(<TranslatorTab />);
    typeSheet(IMPORT_SHEET);
    fireEvent.click(save());
    await waitFor(() => expect(tauriMocks.writeTextFile).toHaveBeenCalledWith("/home/me/song.txt", IMPORT_SHEET));
    expect(dialogMocks.save).toHaveBeenCalledWith({
      defaultPath: "song.txt",
      filters: [{ name: "Text", extensions: ["txt"] }],
    });
  });

  it("suggests sheet.txt when no song is loaded", async () => {
    render(<TranslatorTab />);
    typeSheet(IMPORT_SHEET);
    fireEvent.click(save());
    await waitFor(() => expect(dialogMocks.save).toHaveBeenCalled());
    expect(dialogMocks.save).toHaveBeenCalledWith(expect.objectContaining({ defaultPath: "sheet.txt" }));
  });

  it("writes nothing when the user cancels the dialog", async () => {
    dialogMocks.save.mockResolvedValue(null);
    render(<TranslatorTab />);
    typeSheet(IMPORT_SHEET);
    fireEvent.click(save());
    await waitFor(() => expect(dialogMocks.save).toHaveBeenCalled());
    expect(tauriMocks.writeTextFile).not.toHaveBeenCalled();
  });

  it("records where it saved, and the error when it cannot write, in the app log", async () => {
    render(<TranslatorTab />);
    typeSheet(IMPORT_SHEET);
    fireEvent.click(save());
    await waitFor(() => expect(logMocks.appendLog).toHaveBeenCalledWith("Saved sheet to /home/me/song.txt"));
    tauriMocks.writeTextFile.mockRejectedValue("Permission denied (os error 13)");
    fireEvent.click(save());
    await waitFor(() => expect(logMocks.appendLog).toHaveBeenCalledWith("Failed to save sheet: Permission denied (os error 13)"));
  });

  it("does not touch the Export page: its Save button still saves the generated sheet with its own status line", async () => {
    tauriMocks.isTauri.mockReturnValue(true);
    engineMock.finalNotes = [{}];
    render(<TranslatorTab />);
    typeSheet(IMPORT_SHEET);
    openExport();
    fireEvent.click(screen.getByText("Generate Sheet"));
    await screen.findByText("Generated 2 line(s).");
    fireEvent.click(screen.getByLabelText("Save sheet"));
    await waitFor(() => expect(tauriMocks.writeTextFile).toHaveBeenCalledWith("/home/me/song.txt", SHEET));
    expect(await screen.findByText("Saved to /home/me/song.txt")).toBeTruthy();
  });
});

describe("TranslatorTab Save to library", () => {
  function submitText(value: string) {
    fireEvent.change(workspace().querySelector("textarea") as HTMLTextAreaElement, { target: { value } });
  }

  async function importSheet(value = "t y u") {
    tauriMocks.isTauri.mockReturnValue(true);
    tauriMocks.translateSheetToNotes.mockResolvedValue([{}]);
    submitText(value);
    fireEvent.click(screen.getByText("Submit"));
    await screen.findByText("Save to library");
  }

  beforeEach(() => {
    engineMock.loadTranslatedSheet.mockClear();
    engineMock.setSheetSongId.mockReset();
    engineMock.refreshLibrary.mockReset();
    tauriMocks.translateSheetToNotes.mockReset();
    tauriMocks.createTextSheetSong.mockReset().mockResolvedValue({ song_id: "new-id", name: "Nocturne" });
  });

  it("is not offered before anything has been imported", () => {
    render(<TranslatorTab />);
    expect(screen.queryByText("Save to library")).toBeNull();
  });

  it("is not offered when the import fails", async () => {
    tauriMocks.isTauri.mockReturnValue(true);
    tauriMocks.translateSheetToNotes.mockRejectedValue("bad sheet");
    render(<TranslatorTab />);
    submitText("~~~");
    fireEvent.click(screen.getByText("Submit"));
    await waitFor(() => expect(logMocks.appendLog).toHaveBeenCalledWith("Failed to translate sheet: bad sheet"));
    expect(screen.queryByText("Save to library")).toBeNull();
  });

  it("appears after a successful import without changing the import and play behaviour", async () => {
    render(<TranslatorTab />);
    await importSheet();
    expect(engineMock.loadTranslatedSheet).toHaveBeenCalledWith("t y u", 120);
    expect(tauriMocks.createTextSheetSong).not.toHaveBeenCalled();
  });

  it("saves the imported text and BPM under the typed name, binds the song and refreshes the library", async () => {
    const onSongSaved = vi.fn();
    render(<TranslatorTab songTitle="  Nocturne  " onSongSaved={onSongSaved} />);
    await importSheet("t y u");
    fireEvent.click(screen.getByText("Save to library"));
    await waitFor(() => expect(tauriMocks.createTextSheetSong).toHaveBeenCalledWith("Nocturne", "t y u", 120));
    await waitFor(() => expect(onSongSaved).toHaveBeenCalledWith("new-id"));
    expect(engineMock.setSheetSongId).toHaveBeenCalledWith("new-id");
    expect(engineMock.refreshLibrary).toHaveBeenCalledTimes(1);
    expect(await screen.findByText("Saved to the library as Nocturne.")).toBeTruthy();
    expect(screen.queryByText("Save to library")).toBeNull();
  });

  it("uses the default name when the name is left blank", async () => {
    render(<TranslatorTab />);
    await importSheet();
    fireEvent.click(screen.getByText("Save to library"));
    await waitFor(() => expect(tauriMocks.createTextSheetSong).toHaveBeenCalledWith("Song title", "t y u", 120));
  });

  it("sets the header's thumbnail on the new song when one was chosen, and not otherwise", async () => {
    tauriMocks.setSongThumbnail.mockClear();
    render(<TranslatorTab songImage="data:image/png;base64,AA" />);
    await importSheet();
    fireEvent.click(screen.getByText("Save to library"));
    await waitFor(() => expect(tauriMocks.setSongThumbnail).toHaveBeenCalledWith("new-id", "data:image/png;base64,AA"));
  });

  it("does not touch the thumbnail when none was chosen", async () => {
    tauriMocks.setSongThumbnail.mockClear();
    render(<TranslatorTab />);
    await importSheet();
    fireEvent.click(screen.getByText("Save to library"));
    await waitFor(() => expect(tauriMocks.createTextSheetSong).toHaveBeenCalled());
    expect(tauriMocks.setSongThumbnail).not.toHaveBeenCalled();
  });

  it("has no separate name box: the header title is the only name", async () => {
    render(<TranslatorTab />);
    await importSheet();
    expect(screen.queryByLabelText("Song name")).toBeNull();
  });

  it("saves the text that was imported even if the box is edited afterwards", async () => {
    render(<TranslatorTab />);
    await importSheet("t y u");
    submitText("something else");
    fireEvent.click(screen.getByText("Save to library"));
    await waitFor(() => expect(tauriMocks.createTextSheetSong).toHaveBeenCalledWith("Song title", "t y u", 120));
  });

  it("shows the error and keeps the step when saving fails", async () => {
    tauriMocks.createTextSheetSong.mockRejectedValue("disk full");
    const onSongSaved = vi.fn();
    render(<TranslatorTab onSongSaved={onSongSaved} />);
    await importSheet();
    fireEvent.click(screen.getByText("Save to library"));
    expect(await screen.findByText("Failed to save to the library: disk full")).toBeTruthy();
    expect(screen.getByText("Save to library")).toBeTruthy();
    expect(engineMock.setSheetSongId).not.toHaveBeenCalled();
    expect(onSongSaved).not.toHaveBeenCalled();
  });
});

describe("TranslatorTab from the sidebar (forceImport)", () => {
  it("has no tabs and shows only the text box page", () => {
    render(<TranslatorTab forceImport />);
    expect(document.querySelector(".tab-page__header")).toBeNull();
    expect(screen.queryByText("Export")).toBeNull();
    expect(workspace().querySelector("textarea")).not.toBeNull();
  });

  it("stays on Import even when Export was the stored mode", () => {
    const { unmount } = render(<TranslatorTab />);
    openExport();
    unmount();
    render(<TranslatorTab forceImport />);
    expect(workspace().querySelector("textarea")?.hasAttribute("readonly")).toBe(false);
  });

  it("keeps the tabs when opened from the menu", () => {
    render(<TranslatorTab />);
    expect(header()).not.toBeNull();
  });
});
