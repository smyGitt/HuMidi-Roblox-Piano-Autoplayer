import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SongPage } from "./SongPage";
import type { FolderGroup } from "./groupSaves";
import type { SavedSong } from "./SavedSongsPanel";

const playFromState = vi.hoisted(() => ({
  entry: { saves: [] as string[], shuffle: false },
  setShuffle: vi.fn(),
}));

vi.mock("../../state/usePlayFrom", () => ({
  usePlayFrom: () => ({
    get: () => playFromState.entry,
    toggle: vi.fn(),
    setOrder: vi.fn(),
    setShuffle: playFromState.setShuffle,
  }),
}));

vi.mock("../../state/useSaveMarks", () => ({
  useSaveMarks: () => ({ isHearted: () => false, toggleHeart: vi.fn(), isPinned: () => false, togglePin: vi.fn() }),
}));

vi.mock("../../state/PlaybackEngineContext", () => ({
  usePlaybackEngine: () => ({ sheetSongId: null, midiFilePath: null, loadError: null }),
}));

const appSettings = vi.hoisted(() => ({ hideMidiExtension: true }));
vi.mock("../../state/AppSettingsContext", () => ({ useAppSettings: () => appSettings }));

vi.mock("../../lib/useExportSheet", () => ({
  useExportSheet: () => ({ canExport: false, exportSheet: vi.fn() }),
}));

function group(saves: SavedSong[]): FolderGroup<SavedSong> {
  return { songId: "s1", songName: "Moonlight", midiPath: "C:\\midi\\Moonlight.mid", source: "midi", saves } as FolderGroup<SavedSong>;
}

function page(saves: SavedSong[]) {
  const noop = vi.fn();
  return render(
    <SongPage
      group={group(saves)}
      thumbnail={null}
      onLoadMidi={noop}
      onChangeImage={noop}
      onRemoveImage={noop}
      onReplaceMidi={noop}
      onRenameFolder={vi.fn().mockResolvedValue(null)}
      onRefreshSaves={noop}
      onLoad={noop}
      onLoadAndEdit={noop}
      onRename={noop}
      onDelete={noop}
    />,
  );
}

function save(name: string): SavedSong {
  return { filepath: `C:\\saves\\${name}.json`, saveName: name, songName: "Moonlight", timeStr: "10:00", songId: "s1" };
}

describe("SongPage sections", () => {
  it("shows the Play Instead section with its title, description and shuffle button when the song has no saves", () => {
    page([]);
    expect(screen.getByRole("table", { name: "Play Instead" })).toBeTruthy();
    expect(screen.getByText("Play Instead")).toBeTruthy();
    expect(screen.getByText(/Any saves marked as Play below/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Shuffle" })).toBeTruthy();
  });

  it("shows an empty state in Play Instead instead of rows when no save is marked", () => {
    const { container } = page([save("one")]);
    expect(screen.getByText("No saves marked to play instead.")).toBeTruthy();
    expect(container.querySelectorAll(".play-from-row")).toHaveLength(0);
  });

  it("still shows the Saves section with its empty state when the song has no saves", () => {
    page([]);
    expect(screen.getByText("Saves")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Refresh saves" })).toBeTruthy();
    expect(screen.getByText("No saves yet.")).toBeTruthy();
  });

  it("lists the marked saves in Play Instead and drops the empty state", () => {
    playFromState.entry = { saves: ["C:\\saves\\one.json"], shuffle: false };
    const { container } = page([save("one")]);
    playFromState.entry = { saves: [], shuffle: false };
    expect(screen.queryByText("No saves marked to play instead.")).toBeNull();
    expect(container.querySelectorAll(".play-from-row")).toHaveLength(1);
  });

  it("the shuffle button toggles shuffle from the empty state", () => {
    page([]);
    fireEvent.click(screen.getByRole("button", { name: "Shuffle" }));
    expect(playFromState.setShuffle).toHaveBeenCalledWith("s1", true);
  });
});

describe("SongPage play button and the options drawers", () => {
  function pageWith(saves: SavedSong[]) {
    const handlers = { onPlayMidi: vi.fn(), onLoadMidi: vi.fn(), onLoad: vi.fn() };
    render(
      <SongPage
        group={group(saves)}
        thumbnail={null}
        {...handlers}
        onChangeImage={vi.fn()}
        onRemoveImage={vi.fn()}
        onReplaceMidi={vi.fn()}
        onRenameFolder={vi.fn().mockResolvedValue(null)}
        onRefreshSaves={vi.fn()}
        onLoadAndEdit={vi.fn()}
        onRename={vi.fn()}
        onDelete={vi.fn()}
      />,
    );
    return handlers;
  }

  it("plays the plain MIDI through onPlayMidi when no save is marked", () => {
    playFromState.entry = { saves: [], shuffle: false };
    const handlers = pageWith([save("one")]);
    fireEvent.click(screen.getByRole("button", { name: "Load MIDI" }));
    expect(handlers.onPlayMidi).toHaveBeenCalledWith("s1");
    expect(handlers.onLoadMidi).not.toHaveBeenCalled();
    expect(handlers.onLoad).not.toHaveBeenCalled();
  });

  it("plays a marked save without touching the options drawers", () => {
    playFromState.entry = { saves: [save("one").filepath], shuffle: false };
    const handlers = pageWith([save("one")]);
    fireEvent.click(screen.getByRole("button", { name: "Load MIDI" }));
    expect(handlers.onLoad).toHaveBeenCalledWith(save("one").filepath);
    expect(handlers.onPlayMidi).not.toHaveBeenCalled();
    expect(handlers.onLoadMidi).not.toHaveBeenCalled();
    playFromState.entry = { saves: [], shuffle: false };
  });
});

describe("SongPage hidden MIDI extension", () => {
  function titled(name: string) {
    const noop = vi.fn();
    return render(
      <SongPage
        group={{ songId: "s1", songName: name, midiPath: "C:\\midi\\x.mid", source: "midi", saves: [] } as unknown as FolderGroup<SavedSong>}
        thumbnail={null}
        onLoadMidi={noop}
        onChangeImage={noop}
        onRemoveImage={noop}
        onReplaceMidi={noop}
        onRenameFolder={vi.fn().mockResolvedValue(null)}
        onRefreshSaves={noop}
        onLoad={noop}
        onLoadAndEdit={noop}
        onRename={noop}
        onDelete={noop}
      />,
    );
  }

  it("drops .mid from the song header title when hiding is on", () => {
    appSettings.hideMidiExtension = true;
    const { container } = titled("Moonlight.mid");
    expect(container.querySelector(".file-header__name")?.textContent).toBe("Moonlight");
  });

  it("keeps the full title when hiding is off", () => {
    appSettings.hideMidiExtension = false;
    const { container } = titled("Moonlight.mid");
    expect(container.querySelector(".file-header__name")?.textContent).toBe("Moonlight.mid");
    appSettings.hideMidiExtension = true;
  });
});
