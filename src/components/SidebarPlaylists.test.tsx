import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Sidebar } from "./Sidebar";
import { LogProvider } from "../state/LogContext";
import { PLAYLISTS_KEY, PlaylistsProvider } from "../state/PlaylistsContext";

const tauriMocks = vi.hoisted(() => ({
  isTauri: vi.fn(() => true),
  loadAppConfig: vi.fn<() => Promise<Record<string, unknown>>>(),
  saveAppConfig: vi.fn(() => Promise.resolve()),
  getSaveDir: vi.fn(() => Promise.resolve("C:\\saves")),
  getSongThumbnails: vi.fn(() => Promise.resolve({ s1: "s1.png" } as Record<string, string>)),
  listSaves: vi.fn(() => Promise.resolve([])),
  listSongFolders: vi.fn(() =>
    Promise.resolve([
      { song_id: "s1", name: "Moonlight", midi_path: "C:\\moon.mid", source: "midi" },
      { song_id: "s2", name: "Sheet Song", midi_path: null, source: "text_sheet" },
    ]),
  ),
}));
vi.mock("../lib/tauri", async () => {
  const actual = await vi.importActual<typeof import("../lib/tauri")>("../lib/tauri");
  return { ...actual, ...tauriMocks };
});
vi.mock("../state/PlaybackEngineContext", () => ({
  usePlaybackEngine: () => ({ saveCount: 0, loadFile: vi.fn() }),
}));

const playlists = [
  { id: "p1", name: "Zeta mix", songIds: ["s1"], shuffle: false },
  { id: "p2", name: "Alpha mix", songIds: [], shuffle: false },
];

async function renderSidebar(over: { selectedPlaylistId?: string | null } = {}) {
  tauriMocks.loadAppConfig.mockResolvedValue({ [PLAYLISTS_KEY]: playlists });
  const onSelectPlaylist = vi.fn();
  const onSelectSong = vi.fn();
  render(
    <LogProvider>
      <PlaylistsProvider>
        <Sidebar
          collapsed={false}
          onToggle={vi.fn()}
          onFromText={vi.fn()}
          selectedSongId={null}
          onSelectSong={onSelectSong}
          selectedPlaylistId={over.selectedPlaylistId ?? null}
          onSelectPlaylist={onSelectPlaylist}
        />
      </PlaylistsProvider>
    </LogProvider>,
  );
  await waitFor(() => expect(screen.getByText("Moonlight")).toBeInTheDocument());
  return { onSelectPlaylist, onSelectSong };
}

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  tauriMocks.isTauri.mockReturnValue(true);
  tauriMocks.saveAppConfig.mockClear();
});

const listed = () => Array.from(document.querySelectorAll(".sidebar__song-name")).map((n) => n.textContent);

describe("Sidebar playlists", () => {
  it("lists the playlists first, by name, above the songs", async () => {
    await renderSidebar();
    expect(listed()).toEqual(["Alpha mix", "Zeta mix", "Moonlight", "Sheet Song"]);
  });

  it("the Playlist pill shows only playlists", async () => {
    await renderSidebar();
    fireEvent.click(screen.getByRole("button", { name: "Playlist" }));
    expect(listed()).toEqual(["Alpha mix", "Zeta mix"]);
  });

  it("the MIDI and Text Sheet pills hide the playlists", async () => {
    await renderSidebar();
    fireEvent.click(screen.getByRole("button", { name: "MIDI" }));
    expect(listed()).toEqual(["Moonlight"]);
    fireEvent.click(screen.getByRole("button", { name: "Text Sheet" }));
    expect(listed()).toEqual(["Sheet Song"]);
  });

  it("the list search narrows playlists too", async () => {
    await renderSidebar();
    fireEvent.change(screen.getByLabelText("Search this list"), { target: { value: "zeta" } });
    expect(listed()).toEqual(["Zeta mix"]);
  });

  it("opening a playlist reports its id", async () => {
    const { onSelectPlaylist, onSelectSong } = await renderSidebar();
    fireEvent.click(screen.getByRole("button", { name: "Playlist Zeta mix" }));
    expect(onSelectPlaylist).toHaveBeenCalledWith("p1");
    expect(onSelectSong).not.toHaveBeenCalled();
  });

  it("marks the selected playlist only", async () => {
    await renderSidebar({ selectedPlaylistId: "p2" });
    expect(screen.getByRole("button", { name: "Playlist Alpha mix" })).toHaveAttribute("aria-current", "true");
    expect(screen.getByRole("button", { name: "Playlist Zeta mix" })).toHaveAttribute("aria-current", "false");
  });

  it("a playlist shows the picture of its first song that has one, else the playlist icon", async () => {
    await renderSidebar();
    const withCover = screen.getByRole("button", { name: "Playlist Zeta mix" });
    expect(withCover.querySelector("img")?.getAttribute("src")).toBe("s1.png");
    const without = screen.getByRole("button", { name: "Playlist Alpha mix" });
    expect(without.querySelector("img")).toBeNull();
    expect(without.querySelector(".sidebar__song-placeholder svg")).not.toBeNull();
  });

  it("a playlist picture that fails to load falls back to the icon", async () => {
    await renderSidebar();
    const withCover = screen.getByRole("button", { name: "Playlist Zeta mix" });
    fireEvent.error(withCover.querySelector("img") as HTMLImageElement);
    expect(withCover.querySelector("img")).toBeNull();
  });

  it("the plus menu creates a playlist at once with the default name, with no prompt, and opens it as new", async () => {
    const { onSelectPlaylist } = await renderSidebar();
    fireEvent.click(screen.getByRole("button", { name: "Add song" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "New playlist" }));
    expect(screen.queryByLabelText("Playlist name")).toBeNull();
    expect(onSelectPlaylist).toHaveBeenCalledTimes(1);
    expect(onSelectPlaylist).toHaveBeenCalledWith(expect.any(String), true);
    expect(screen.getByRole("button", { name: "Playlist New playlist" })).toBeInTheDocument();
  });

  it("a second new playlist gets the next default name", async () => {
    await renderSidebar();
    fireEvent.click(screen.getByRole("button", { name: "Add song" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "New playlist" }));
    fireEvent.click(screen.getByRole("button", { name: "Add song" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "New playlist" }));
    expect(screen.getByRole("button", { name: "Playlist New playlist 2" })).toBeInTheDocument();
  });

  it("picking an existing playlist opens it as not new", async () => {
    const { onSelectPlaylist } = await renderSidebar();
    fireEvent.click(screen.getByRole("button", { name: "Playlist Zeta mix" }));
    expect(onSelectPlaylist).toHaveBeenCalledWith("p1");
  });

  it("opening a playlist without a handler does nothing", async () => {
    tauriMocks.loadAppConfig.mockResolvedValue({ [PLAYLISTS_KEY]: playlists });
    render(
      <LogProvider>
        <PlaylistsProvider>
          <Sidebar collapsed={false} onToggle={vi.fn()} onFromText={vi.fn()} selectedSongId={null} onSelectSong={vi.fn()} />
        </PlaylistsProvider>
      </LogProvider>,
    );
    await waitFor(() => expect(screen.getByText("Moonlight")).toBeInTheDocument());
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Playlist Zeta mix" }));
    });
    expect(screen.getByRole("button", { name: "Playlist Zeta mix" })).toBeInTheDocument();
  });
});
