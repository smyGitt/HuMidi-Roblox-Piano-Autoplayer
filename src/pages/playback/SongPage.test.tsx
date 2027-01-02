import { fireEvent, render, screen } from "@testing-library/react";
import { WaveformIcon, WaveformSlashIcon } from "@phosphor-icons/react";
import { VisualizerPanelProvider, type VisualizerPanelState } from "../../state/VisualizerPanelContext";
import { describe, expect, it, vi } from "vitest";
import { SongPage } from "./SongPage";
import type { FolderGroup } from "./groupSaves";
import type { SavedSong } from "./SavedSongsPanel";

const playFromState = vi.hoisted(() => ({
  entry: { saves: [] as string[], shuffle: false },
  choose: vi.fn(),
}));

vi.mock("../../state/usePlayFrom", () => ({
  usePlayFrom: () => ({
    get: () => playFromState.entry,
    toggle: vi.fn(),
    choose: playFromState.choose,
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

const originState = vi.hoisted(() => ({ origin: null as { url: string; author: string | null } | null }));
vi.mock("@tauri-apps/plugin-opener", () => ({ openUrl: vi.fn() }));

function group(saves: SavedSong[]): FolderGroup<SavedSong> {
  return {
    songId: "s1",
    songName: "Moonlight",
    midiPath: "C:\\midi\\Moonlight.mid",
    source: "midi",
    origin: originState.origin,
    saves,
  } as FolderGroup<SavedSong>;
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

describe("SongPage credit", () => {
  it("credits the MuseScore author and links to the score when the song came from MuseScore", () => {
    originState.origin = { url: "https://musescore.com/user/1/scores/2", author: "Jane Composer" };
    page([]);
    expect(screen.getByText("Jane Composer")).toBeTruthy();
    expect(screen.getByRole("link", { name: "View score on MuseScore" }).getAttribute("href")).toBe(
      "https://musescore.com/user/1/scores/2",
    );
    originState.origin = null;
  });

  it("puts the credit right under the song name, in the header above the button row", () => {
    originState.origin = { url: "https://musescore.com/user/1/scores/2", author: "Jane Composer" };
    page([]);
    const info = screen.getByText("Jane Composer").closest(".file-header__info");
    expect(info).toBeTruthy();
    expect(info!.textContent).toContain("Moonlight");
    expect(info!.contains(screen.getByRole("link", { name: "View score on MuseScore" }))).toBe(true);
    expect(info!.contains(screen.getByRole("button", { name: "Load MIDI" }))).toBe(false);
    originState.origin = null;
  });

  it("shows no credit for a song that did not come from MuseScore", () => {
    originState.origin = null;
    page([]);
    expect(screen.queryByRole("link", { name: "View score on MuseScore" })).toBeNull();
  });
});

describe("SongPage add to playlist", () => {
  it("the song options menu opens the Add to playlist dialog for this song", () => {
    page([]);
    fireEvent.click(screen.getByRole("button", { name: "Song options" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Add to playlist" }));
    expect(screen.getByText("Add Moonlight to a playlist")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(screen.queryByText("Add Moonlight to a playlist")).toBeNull();
  });
});

describe("SongPage sections", () => {
  it("has no Play Instead section, note or shuffle button any more", () => {
    const { container } = page([save("one")]);
    expect(screen.queryByText("Play Instead")).toBeNull();
    expect(screen.queryByRole("table", { name: "Play Instead" })).toBeNull();
    expect(screen.queryByText(/Any saves marked as Play below/)).toBeNull();
    expect(screen.queryByRole("button", { name: "Shuffle" })).toBeNull();
    expect(container.querySelectorAll(".play-from-row")).toHaveLength(0);
  });

  it("still shows the Saves section with its empty state when the song has no saves", () => {
    page([]);
    expect(screen.getByText("Saves")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Refresh saves" })).toBeTruthy();
    expect(screen.getByText("No saves yet.")).toBeTruthy();
  });

  it("puts Play from and its pill in the header, under the buttons row that holds the play button", () => {
    const { container } = page([save("one")]);
    const main = container.querySelector(".file-header--song .file-header__main") as HTMLElement;
    const children = [...main.children].map((el) => el.className);
    expect(children.indexOf("file-header__buttons")).toBeGreaterThanOrEqual(0);
    expect(children.findIndex((c) => c.includes("play-from-menu"))).toBe(children.indexOf("file-header__buttons") + 1);
    expect(screen.getByText("Play from")).toBeTruthy();
  });

  it("shows Original MIDI on the pill and lists it first, then the saves, when nothing is chosen", () => {
    page([save("one"), save("two")]);
    expect(screen.getByRole("button", { name: "Play from Original MIDI" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Play from/ }));
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(["Original MIDI", "one", "two"]);
  });

  it("shows the chosen save on the pill", () => {
    playFromState.entry = { saves: [save("two").filepath], shuffle: false };
    page([save("one"), save("two")]);
    playFromState.entry = { saves: [], shuffle: false };
    expect(screen.getByRole("button", { name: "Play from two" })).toBeTruthy();
  });

  it("chooses a save from the pill for this song", () => {
    page([save("one"), save("two")]);
    fireEvent.click(screen.getByRole("button", { name: /Play from/ }));
    fireEvent.click(screen.getByRole("option", { name: "two" }));
    expect(playFromState.choose).toHaveBeenCalledWith("s1", save("two").filepath);
  });

  it("chooses the original MIDI from the pill for this song", () => {
    playFromState.entry = { saves: [save("one").filepath], shuffle: false };
    page([save("one")]);
    playFromState.entry = { saves: [], shuffle: false };
    fireEvent.click(screen.getByRole("button", { name: /Play from/ }));
    fireEvent.click(screen.getByRole("option", { name: "Original MIDI" }));
    expect(playFromState.choose).toHaveBeenCalledWith("s1", null);
  });

  it("ignores a chosen save that was deleted and shows Original MIDI", () => {
    playFromState.entry = { saves: ["C:\\saves\\gone.json"], shuffle: false };
    page([save("one")]);
    playFromState.entry = { saves: [], shuffle: false };
    expect(screen.getByRole("button", { name: "Play from Original MIDI" })).toBeTruthy();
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

  it("plays the chosen save, the first one if an older version left several marked", () => {
    playFromState.entry = { saves: [save("one").filepath, save("two").filepath], shuffle: true };
    const handlers = pageWith([save("one"), save("two")]);
    playFromState.entry = { saves: [], shuffle: false };
    for (let i = 0; i < 5; i += 1) fireEvent.click(screen.getByRole("button", { name: "Load MIDI" }));
    expect(handlers.onLoad.mock.calls.every(([path]) => path === save("one").filepath)).toBe(true);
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

describe("SongPage visualizer button", () => {
  function withPanel(panel: VisualizerPanelState) {
    const noop = vi.fn();
    return render(
      <VisualizerPanelProvider value={panel}>
        <SongPage
          group={group([])}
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
        />
      </VisualizerPanelProvider>,
    );
  }

  function pathsOf(html: string): string[] {
    return [...html.matchAll(/ d="([^"]+)"/g)].map((match) => match[1]);
  }

  it("sits right after the Load MIDI play button in the header's button row", () => {
    const { container } = withPanel({ open: false, toggle: vi.fn() });
    const row = container.querySelector(".file-header__buttons") as HTMLElement;
    const labels = [...row.querySelectorAll("button")].map((b) => b.getAttribute("title"));
    expect(labels.slice(0, 2)).toEqual(["Load MIDI", "Show visualizer"]);
  });

  it("draws the Waveform icon in its default weight", () => {
    withPanel({ open: false, toggle: vi.fn() });
    const expected = render(<WaveformIcon />);
    const expectedPaths = pathsOf(expected.container.innerHTML);
    expected.unmount();
    expect(pathsOf((screen.getByTitle("Show visualizer") as HTMLElement).innerHTML)).toEqual(expectedPaths);
  });

  it("swaps to the Waveform Slash icon, in its default weight, while the panel is open", () => {
    withPanel({ open: true, toggle: vi.fn() });
    const expected = render(<WaveformSlashIcon />);
    const expectedPaths = pathsOf(expected.container.innerHTML);
    expected.unmount();
    const actual = pathsOf((screen.getByTitle("Hide visualizer") as HTMLElement).innerHTML);
    expect(actual).toEqual(expectedPaths);
    const plain = render(<WaveformIcon />);
    expect(actual).not.toEqual(pathsOf(plain.container.innerHTML));
  });

  it("is pressed and offers to hide the panel while it is open", () => {
    withPanel({ open: true, toggle: vi.fn() });
    expect(screen.getByTitle("Hide visualizer").getAttribute("aria-pressed")).toBe("true");
    expect(screen.queryByTitle("Show visualizer")).toBeNull();
  });

  it("is not pressed while the panel is closed", () => {
    withPanel({ open: false, toggle: vi.fn() });
    expect(screen.getByTitle("Show visualizer").getAttribute("aria-pressed")).toBe("false");
  });

  it("toggles the panel when clicked", () => {
    const toggle = vi.fn();
    withPanel({ open: false, toggle });
    fireEvent.click(screen.getByTitle("Show visualizer"));
    expect(toggle).toHaveBeenCalledTimes(1);
  });

  it("is never disabled, since the panel holds the settings that switch the visualizer on", () => {
    withPanel({ open: false, toggle: vi.fn() });
    expect((screen.getByTitle("Show visualizer") as HTMLButtonElement).disabled).toBe(false);
  });

  it("works without a provider as a closed, inert button", () => {
    page([]);
    fireEvent.click(screen.getByTitle("Show visualizer"));
    expect(screen.getByTitle("Show visualizer").getAttribute("aria-pressed")).toBe("false");
  });
});
