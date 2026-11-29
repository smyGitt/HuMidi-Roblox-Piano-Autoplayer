import { FolderOpenIcon } from "@phosphor-icons/react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FileHeader } from "./FileHeader";

const tauriMocks = vi.hoisted(() => ({
  isTauri: vi.fn(() => true),
  checkSaveName: vi.fn<(name: string, overwrite: boolean) => Promise<string>>(),
}));

const pickMock = vi.hoisted(() => ({ pickMidiFile: vi.fn<(onPicked: (name: string) => void) => void>() }));
vi.mock("../lib/pickMidiFile", () => pickMock);

const songImage = vi.hoisted(() => ({
  image: null as string | null,
  error: null as string | null,
  canChoose: true,
  choose: vi.fn(),
  remove: vi.fn(),
  clearImage: vi.fn(),
  dismissError: vi.fn(),
}));
vi.mock("../state/SongImageContext", () => ({ useSongImage: () => songImage }));
vi.mock("../lib/tauri", () => tauriMocks);

const engine = vi.hoisted(() => ({
  fileName: "song.mid",
  parts: [{ name: "a", meta: "b" }],
  hasCompiledNotes: true,
  isSaving: false,
  save: vi.fn<(name?: string, overwrite?: boolean) => Promise<{ path: string } | { error: string }>>(),
  openFileBrowser: vi.fn(),
  loadFile: vi.fn(),
  clearSong: vi.fn(),
}));
vi.mock("../state/PlaybackEngineContext", () => ({ usePlaybackEngine: () => engine }));

const appSettings = vi.hoisted(() => ({ allowOverwriteSaves: false }));
vi.mock("../state/AppSettingsContext", () => ({ useAppSettings: () => appSettings }));

function nameInput(): HTMLInputElement {
  return screen.getByRole("textbox") as HTMLInputElement;
}

beforeEach(() => {
  tauriMocks.isTauri.mockReturnValue(true);
  pickMock.pickMidiFile.mockReset();
  engine.openFileBrowser.mockReset();
  engine.loadFile.mockReset();
  songImage.image = null;
  songImage.error = null;
  songImage.canChoose = true;
  songImage.choose.mockReset();
  songImage.remove.mockReset();
  songImage.clearImage.mockReset();
  songImage.dismissError.mockReset();
  appSettings.allowOverwriteSaves = false;
  tauriMocks.checkSaveName.mockReset().mockImplementation((name) => Promise.resolve(name.trim()));
  engine.isSaving = false;
  engine.save.mockReset().mockResolvedValue({ path: "/saves/x.json" });
});

describe("FileHeader save flow", () => {
  it("Save opens a name dialog prefilled with just the file name", () => {
    render(<FileHeader />);
    expect(screen.queryByText("Save playback", { selector: ".modal__title" })).toBeNull();
    fireEvent.click(screen.getByLabelText("Save playback"));
    expect(screen.getByText("Save playback", { selector: ".modal__title" })).toBeTruthy();
    expect(nameInput().value).toBe("song");
    expect(document.querySelector(".modal__title-row button")).toBeNull();
  });

  it("checks the name, closes the dialog and saves with exactly the typed name", async () => {
    render(<FileHeader />);
    fireEvent.click(screen.getByLabelText("Save playback"));
    fireEvent.change(nameInput(), { target: { value: " My Song " } });
    fireEvent.click(screen.getByText("Save", { selector: ".modal__footer .btn" }));
    await waitFor(() => expect(engine.save).toHaveBeenCalledWith("My Song", false));
    expect(tauriMocks.checkSaveName).toHaveBeenCalledWith(" My Song ", false);
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("Enter in the name field saves", async () => {
    render(<FileHeader />);
    fireEvent.click(screen.getByLabelText("Save playback"));
    fireEvent.change(nameInput(), { target: { value: "quick" } });
    fireEvent.keyDown(nameInput(), { key: "Enter" });
    await waitFor(() => expect(engine.save).toHaveBeenCalledWith("quick", false));
  });

  it("a name that fails the check keeps the dialog open with the error and does not save", async () => {
    tauriMocks.checkSaveName.mockRejectedValue('A save named "taken" already exists.');
    render(<FileHeader />);
    fireEvent.click(screen.getByLabelText("Save playback"));
    fireEvent.change(nameInput(), { target: { value: "taken" } });
    fireEvent.click(screen.getByText("Save", { selector: ".modal__footer .btn" }));
    await waitFor(() => expect(screen.getByText('A save named "taken" already exists.')).toBeTruthy());
    expect(engine.save).not.toHaveBeenCalled();
    expect(nameInput().value).toBe("taken");
  });

  it("a backend save failure reopens the dialog with the typed name and the error", async () => {
    engine.save.mockResolvedValue({ error: "disk full" });
    render(<FileHeader />);
    fireEvent.click(screen.getByLabelText("Save playback"));
    fireEvent.change(nameInput(), { target: { value: "keepme" } });
    fireEvent.click(screen.getByText("Save", { selector: ".modal__footer .btn" }));
    await waitFor(() => expect(screen.getByText("disk full")).toBeTruthy());
    expect(nameInput().value).toBe("keepme");
  });

  it("Cancel closes the dialog without checking or saving", () => {
    render(<FileHeader />);
    fireEvent.click(screen.getByLabelText("Save playback"));
    fireEvent.click(screen.getByText("Cancel"));
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(tauriMocks.checkSaveName).not.toHaveBeenCalled();
    expect(engine.save).not.toHaveBeenCalled();
  });

  it("the Saving... modal carries the PedalAI note under the spinner", () => {
    engine.isSaving = true;
    render(<FileHeader />);
    const note = screen.getByText("Saving might take long if you have PedalAI selected, and have not generated pedal events yet.");
    expect(note.className).toBe("saving-dialog__note");
    expect(note.closest(".saving-dialog")).not.toBeNull();
  });

  it("shows the Saving... modal with the spinner only while a save is in progress", () => {
    engine.isSaving = true;
    const { unmount } = render(<FileHeader />);
    expect(screen.getByText("Saving...", { selector: ".modal__title" })).toBeTruthy();
    expect(document.querySelector(".saving-dialog .spinner")).not.toBeNull();
    expect(document.querySelector(".modal__title-row button")).toBeNull();
    unmount();

    engine.isSaving = false;
    render(<FileHeader />);
    expect(screen.queryByText("Saving...", { selector: ".modal__title" })).toBeNull();
  });

  it("outside the desktop app the backend name check is skipped", async () => {
    tauriMocks.isTauri.mockReturnValue(false);
    render(<FileHeader />);
    fireEvent.click(screen.getByLabelText("Save playback"));
    fireEvent.change(nameInput(), { target: { value: "preview" } });
    fireEvent.click(screen.getByText("Save", { selector: ".modal__footer .btn" }));
    await waitFor(() => expect(engine.save).toHaveBeenCalledWith("preview", false));
    expect(tauriMocks.checkSaveName).not.toHaveBeenCalled();
  });
});

describe("FileHeader save flow with overwriting allowed", () => {
  function saveAs(name: string) {
    render(<FileHeader />);
    fireEvent.click(screen.getByLabelText("Save playback"));
    fireEvent.change(nameInput(), { target: { value: name } });
    fireEvent.click(screen.getByText("Save", { selector: ".modal__footer .btn" }));
  }

  it("asks the name check to allow an existing name and saves with overwriting on", async () => {
    appSettings.allowOverwriteSaves = true;
    saveAs("taken");
    await waitFor(() => expect(engine.save).toHaveBeenCalledWith("taken", true));
    expect(tauriMocks.checkSaveName).toHaveBeenCalledWith("taken", true);
  });

  it("still shows a name problem the check reports, such as an invalid character", async () => {
    appSettings.allowOverwriteSaves = true;
    tauriMocks.checkSaveName.mockRejectedValue("That name has an invalid character.");
    saveAs("a/b");
    await waitFor(() => expect(screen.getByText("That name has an invalid character.")).toBeTruthy());
    expect(engine.save).not.toHaveBeenCalled();
  });

  it("with overwriting off a taken name is still refused", async () => {
    tauriMocks.checkSaveName.mockRejectedValue('A save named "taken" already exists.');
    saveAs("taken");
    await waitFor(() => expect(screen.getByText('A save named "taken" already exists.')).toBeTruthy());
    expect(tauriMocks.checkSaveName).toHaveBeenCalledWith("taken", false);
    expect(engine.save).not.toHaveBeenCalled();
  });
});

describe("FileHeader open file button", () => {
  function openButton(): HTMLElement {
    return screen.getByLabelText("Open file");
  }

  it("draws the filled open-folder icon at the medium size", () => {
    render(<FileHeader />);
    const paths = (html: string) => [...html.matchAll(/ d="([^"]+)"/g)].map((match) => match[1]);
    const expected = render(<FolderOpenIcon weight="fill" />);
    expect(paths(openButton().innerHTML)).toEqual(paths(expected.container.innerHTML));
    expect(openButton().className).toContain("btn--md");
  });

  it("opens the app's file browser in the desktop app", () => {
    render(<FileHeader />);
    fireEvent.click(openButton());
    expect(engine.openFileBrowser).toHaveBeenCalledTimes(1);
    expect(pickMock.pickMidiFile).not.toHaveBeenCalled();
  });

  it("uses the browser file picker outside the desktop app and loads the picked file", () => {
    tauriMocks.isTauri.mockReturnValue(false);
    render(<FileHeader />);
    fireEvent.click(openButton());
    expect(engine.openFileBrowser).not.toHaveBeenCalled();
    pickMock.pickMidiFile.mock.calls[0][0]("song.mid");
    expect(engine.loadFile).toHaveBeenCalledWith("song.mid", "song.mid");
  });

  it("has no Replace button any more", () => {
    render(<FileHeader />);
    expect(screen.queryByLabelText("Replace")).toBeNull();
  });
});

describe("FileHeader song image", () => {
  const IMAGE_URL = "data:image/png;base64,AAEC";

  function tile(): HTMLButtonElement {
    return screen.getByLabelText("Choose song image") as HTMLButtonElement;
  }

  it("shows the music note icon, with no image and no cover class, when there is no thumbnail", () => {
    render(<FileHeader />);
    expect(tile().querySelector("svg")).not.toBeNull();
    expect(document.querySelector(".file-header__image")).toBeNull();
    expect(screen.queryByLabelText("Remove song image")).toBeNull();
  });

  it("shows the thumbnail in the tile instead of the icon and marks the header as covered", () => {
    songImage.image = IMAGE_URL;
    render(<FileHeader />);
    expect((document.querySelector(".file-header__image") as HTMLImageElement).src).toBe(IMAGE_URL);
    expect(tile().querySelector("svg")).toBeNull();
    expect(screen.getByLabelText("Remove song image")).toBeTruthy();
  });

  it("falls back to the icon when the image fails to display", () => {
    songImage.image = IMAGE_URL;
    render(<FileHeader />);
    fireEvent.error(document.querySelector(".file-header__image") as HTMLImageElement);
    expect(songImage.clearImage).toHaveBeenCalledTimes(1);
  });

  it("clicking the tile asks to choose an image", () => {
    render(<FileHeader />);
    fireEvent.click(tile());
    expect(songImage.choose).toHaveBeenCalledTimes(1);
  });

  it("the tile is disabled when no image can be chosen", () => {
    songImage.canChoose = false;
    render(<FileHeader />);
    expect(tile().disabled).toBe(true);
  });

  it("the trash button asks to remove the image", () => {
    songImage.image = IMAGE_URL;
    render(<FileHeader />);
    fireEvent.click(screen.getByLabelText("Remove song image"));
    expect(songImage.remove).toHaveBeenCalledTimes(1);
  });

  it("shows the failure in the app's own modal and dismisses it with OK", () => {
    songImage.error = "Could not change the song image: locked";
    const alertSpy = vi.spyOn(window, "alert").mockImplementation(() => {});
    render(<FileHeader />);
    expect(screen.getByText("Song image", { selector: ".modal__title" })).toBeTruthy();
    expect(screen.getByText("Could not change the song image: locked")).toBeTruthy();
    fireEvent.click(screen.getByText("OK"));
    expect(songImage.dismissError).toHaveBeenCalledTimes(1);
    expect(alertSpy).not.toHaveBeenCalled();
    alertSpy.mockRestore();
  });

  it("shows no modal when there is no failure", () => {
    render(<FileHeader />);
    expect(screen.queryByText("Song image", { selector: ".modal__title" })).toBeNull();
  });
});

describe("FileHeader button group", () => {
  function actions(): HTMLElement {
    return document.querySelector(".file-header__actions") as HTMLElement;
  }

  it("keeps Open file, Save and Clear together in one group", () => {
    render(<FileHeader />);
    for (const label of ["Open file", "Save playback", "Clear"]) {
      expect(actions().contains(screen.getByLabelText(label))).toBe(true);
    }
    expect(actions().querySelectorAll("button")).toHaveLength(3);
  });

  it("puts the Remove song image button in the same group, before Save, when an image is set", () => {
    songImage.image = "data:image/png;base64,AAEC";
    render(<FileHeader />);
    const buttons = [...actions().querySelectorAll("button")].map((b) => b.getAttribute("aria-label"));
    expect(buttons).toEqual(["Remove song image", "Open file", "Save playback", "Clear"]);
  });

  it("keeps the song tile and the name outside the group", () => {
    render(<FileHeader />);
    expect(actions().contains(screen.getByLabelText("Choose song image"))).toBe(false);
    expect(actions().contains(screen.getByText("song.mid"))).toBe(false);
  });
});

describe("FileHeader glow preset", () => {
  it("gives every button in the group the glow preset", () => {
    songImage.image = "data:image/png;base64,AAEC";
    render(<FileHeader />);
    const buttons = document.querySelectorAll(".file-header__actions button");
    expect(buttons).toHaveLength(4);
    for (const button of buttons) expect(button.className).toContain("btn--glow");
  });

  it("does not give the song tile the glow preset", () => {
    render(<FileHeader />);
    expect(screen.getByLabelText("Choose song image").className).not.toContain("btn--glow");
  });
});

describe("FileHeader tile is a Button", () => {
  it("is rendered by the Button component as the bare variant, not a raw button element", () => {
    render(<FileHeader />);
    const tile = screen.getByLabelText("Choose song image");
    expect(tile.className.split(" ")).toEqual(expect.arrayContaining(["btn", "btn--bare", "file-header__tile"]));
  });
});
