import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PlaylistPage } from "./PlaylistPage";
import { PLAYLISTS_KEY, PlaylistsProvider } from "../../state/PlaylistsContext";
import type { Playlist } from "./playlists";

const tauriMocks = vi.hoisted(() => ({
  isTauri: vi.fn(() => true),
  loadAppConfig: vi.fn<() => Promise<Record<string, unknown>>>(),
  saveAppConfig: vi.fn(() => Promise.resolve()),
  listSongFolders: vi.fn(),
  getSongThumbnails: vi.fn(),
  getSaveDir: vi.fn(),
  listSaves: vi.fn(),
}));
vi.mock("../../lib/tauri", () => tauriMocks);

const folders = [
  { song_id: "a", name: "Alpha", midi_path: "C:\\a.mid", source: "midi" },
  { song_id: "b", name: "Beta", midi_path: "C:\\b.mid", source: "midi" },
  { song_id: "c", name: "Gamma", midi_path: null, source: "midi" },
  { song_id: "d", name: "Delta", midi_path: "C:\\d.mid", source: "midi" },
];

function makePlayer(over: Partial<Record<string, unknown>> = {}) {
  return {
    playlistId: null as string | null,
    nowPlayingSongId: null as string | null,
    hasNext: false,
    hasPrevious: false,
    repeat: "off",
    upNext: [] as string[],
    toggleRepeat: vi.fn(),
    playNext: vi.fn(),
    addToQueue: vi.fn(),
    clearQueue: vi.fn(),
    start: vi.fn(),
    generate: vi.fn(),
    next: vi.fn(),
    previous: vi.fn(),
    stop: vi.fn(),
    ...over,
  };
}

async function renderPage(playlists: Playlist[], player = makePlayer(), playlistId = "p", renameOnOpen = false) {
  tauriMocks.loadAppConfig.mockResolvedValue({ [PLAYLISTS_KEY]: playlists });
  const onDeleted = vi.fn();
  render(
    <PlaylistsProvider>
      <PlaylistPage playlistId={playlistId} player={player as never} onDeleted={onDeleted} renameOnOpen={renameOnOpen} />
    </PlaylistsProvider>,
  );
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
  return { player, onDeleted };
}

const base = (over: Partial<Playlist> = {}): Playlist => ({ id: "p", name: "Mix", songIds: ["a", "b", "c"], shuffle: false, ...over });

beforeEach(() => {
  tauriMocks.isTauri.mockReturnValue(true);
  tauriMocks.loadAppConfig.mockReset();
  tauriMocks.saveAppConfig.mockClear();
  tauriMocks.listSongFolders.mockReset().mockResolvedValue(folders);
  tauriMocks.getSongThumbnails.mockReset().mockResolvedValue({ a: "a.png" });
  tauriMocks.getSaveDir.mockReset().mockResolvedValue("C:\\saves");
  tauriMocks.listSaves.mockReset().mockResolvedValue([]);
  vi.restoreAllMocks();
});

describe("PlaylistPage", () => {
  it("says so when the playlist does not exist", async () => {
    await renderPage([], makePlayer(), "zz");
    expect(screen.getByText("That playlist is gone.")).toBeInTheDocument();
  });

  it("shows the name, the song count and the songs in order", async () => {
    await renderPage([base()]);
    expect(screen.getByText("Mix")).toBeInTheDocument();
    expect(screen.getByText("3 songs")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText("Alpha")).toBeInTheDocument());
    const rows = within(screen.getByRole("table")).getAllByRole("row");
    expect(rows.map((r) => r.querySelector(".playlist-row__number")?.textContent)).toEqual(["1", "2", "3"]);
  });

  it("counts one song in the singular", async () => {
    await renderPage([base({ songIds: ["a"] })]);
    expect(screen.getByText("1 song")).toBeInTheDocument();
  });

  it("shows an empty playlist's hint and cannot play it", async () => {
    await renderPage([base({ songIds: [] })]);
    expect(screen.getByText("No songs yet. Add some from your library.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Play" })).toBeDisabled();
  });

  it("marks a song that left the library, and cannot play it", async () => {
    await renderPage([base({ songIds: ["a", "gone"] })]);
    await waitFor(() => expect(screen.getByText("Alpha")).toBeInTheDocument());
    expect(screen.getByRole("button", { name: "Song no longer in the library" })).toBeDisabled();
  });

  it("Play starts the playlist with only the playable songs", async () => {
    const { player } = await renderPage([base()]);
    await waitFor(() => expect(screen.getByText("Alpha")).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: "Play" }));
    expect(player.start).toHaveBeenCalledWith(expect.objectContaining({ id: "p" }), ["a", "b"]);
  });

  it("clicking a song starts the playlist at that song", async () => {
    const { player } = await renderPage([base()]);
    await waitFor(() => expect(screen.getByText("Beta")).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: "Play Beta" }));
    expect(player.start).toHaveBeenCalledWith(expect.objectContaining({ id: "p" }), ["a", "b"], "b");
  });

  it("a song with no MIDI cannot be played from its row", async () => {
    await renderPage([base()]);
    await waitFor(() => expect(screen.getByText("Gamma")).toBeInTheDocument());
    expect(screen.getByRole("button", { name: "Play Gamma" })).toBeDisabled();
  });

  it("the shuffle button shows and flips the playlist's shuffle", async () => {
    await renderPage([base()]);
    const shuffle = screen.getByRole("button", { name: "Shuffle" });
    expect(shuffle).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(shuffle);
    expect(screen.getByRole("button", { name: "Shuffle" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "Shuffle" }));
    expect(screen.getByRole("button", { name: "Shuffle" })).toHaveAttribute("aria-pressed", "false");
  });

  it("shows the transport buttons and the playing row only while this playlist plays", async () => {
    const idle = makePlayer();
    await renderPage([base()], idle);
    expect(screen.queryByRole("button", { name: "Next song" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Stop playlist" })).toBeNull();
  });

  it("while it plays, highlights the song and wires previous, next and stop", async () => {
    const player = makePlayer({ playlistId: "p", nowPlayingSongId: "b", hasNext: true, hasPrevious: true });
    await renderPage([base()], player);
    await waitFor(() => expect(screen.getByText("Beta")).toBeInTheDocument());
    expect(screen.getByRole("button", { name: "Play Beta" }).closest("[role=row]")).toHaveAttribute("aria-current", "true");
    expect(screen.getByRole("button", { name: "Play Alpha" }).closest("[role=row]")).not.toHaveAttribute("aria-current");
    fireEvent.click(screen.getByRole("button", { name: "Previous song" }));
    fireEvent.click(screen.getByRole("button", { name: "Next song" }));
    fireEvent.click(screen.getByRole("button", { name: "Stop playlist" }));
    expect(player.previous).toHaveBeenCalledTimes(1);
    expect(player.next).toHaveBeenCalledTimes(1);
    expect(player.stop).toHaveBeenCalledTimes(1);
  });

  it("disables previous and next at the ends", async () => {
    await renderPage([base()], makePlayer({ playlistId: "p", nowPlayingSongId: "a", hasNext: false, hasPrevious: false }));
    expect(screen.getByRole("button", { name: "Previous song" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Next song" })).toBeDisabled();
  });

  it("another playlist playing does not light this one", async () => {
    await renderPage([base()], makePlayer({ playlistId: "other", nowPlayingSongId: "a" }));
    await waitFor(() => expect(screen.getByText("Alpha")).toBeInTheDocument());
    expect(screen.queryByRole("button", { name: "Stop playlist" })).toBeNull();
    expect(screen.getByRole("button", { name: "Play Alpha" }).closest("[role=row]")).not.toHaveAttribute("aria-current");
  });

  it("moves songs up and down, with the first up and the last down disabled", async () => {
    await renderPage([base()]);
    await waitFor(() => expect(screen.getByText("Alpha")).toBeInTheDocument());
    expect(screen.getByRole("button", { name: "Move Alpha up" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Move Gamma down" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Move Alpha down" }));
    const names = () => screen.getAllByRole("row").map((r) => r.querySelector(".playlist-row__name")?.textContent);
    expect(names()).toEqual(["Beta", "Alpha", "Gamma"]);
    fireEvent.click(screen.getByRole("button", { name: "Move Gamma up" }));
    expect(names()).toEqual(["Beta", "Gamma", "Alpha"]);
  });

  it("removes a song from the playlist only", async () => {
    await renderPage([base()]);
    await waitFor(() => expect(screen.getByText("Alpha")).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: "Remove Beta from the playlist" }));
    expect(screen.queryByText("Beta")).toBeNull();
    expect(screen.getByText("2 songs")).toBeInTheDocument();
  });

  it("a song that left the library can still be moved and removed", async () => {
    await renderPage([base({ songIds: ["gone", "a"] })]);
    await waitFor(() => expect(screen.getByText("Alpha")).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: "Move song down" }));
    fireEvent.click(screen.getByRole("button", { name: "Remove song from the playlist" }));
    expect(screen.getByText("1 song")).toBeInTheDocument();
  });

  it("Add songs offers the library songs not in the playlist and adds the picked ones", async () => {
    await renderPage([base({ songIds: ["a"] })]);
    await waitFor(() => expect(screen.getByText("Alpha")).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: "Add songs" }));
    expect(screen.queryByLabelText("Alpha")).toBeNull();
    fireEvent.click(screen.getByLabelText("Delta"));
    fireEvent.click(screen.getByRole("button", { name: "Add 1" }));
    expect(screen.getByText("2 songs")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add 1" })).toBeNull();
  });

  it("Add songs can be cancelled", async () => {
    await renderPage([base()]);
    fireEvent.click(screen.getByRole("button", { name: "Add songs" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByText("Add songs", { selector: ".modal__title" })).toBeNull();
  });

  it("Rename turns the title into an inline field that saves on Enter", async () => {
    await renderPage([base()]);
    fireEvent.click(screen.getByRole("button", { name: "Rename playlist" }));
    const input = screen.getByLabelText("Playlist name") as HTMLInputElement;
    expect(input.value).toBe("Mix");
    fireEvent.change(input, { target: { value: "Night" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(screen.queryByLabelText("Playlist name")).toBeNull();
    expect(screen.getByText("Night")).toBeInTheDocument();
  });

  it("clicking the title starts editing it, with the name selected", async () => {
    await renderPage([base()]);
    fireEvent.click(screen.getByRole("button", { name: "Mix" }));
    const input = screen.getByLabelText("Playlist name") as HTMLInputElement;
    expect(document.activeElement).toBe(input);
    expect(input.selectionEnd).toBe("Mix".length);
    fireEvent.change(input, { target: { value: "Night" } });
    fireEvent.blur(input);
    expect(screen.getByRole("button", { name: "Night" })).toBeInTheDocument();
  });

  it("Escape in the title field keeps the old name", async () => {
    await renderPage([base()]);
    fireEvent.click(screen.getByRole("button", { name: "Rename playlist" }));
    const input = screen.getByLabelText("Playlist name");
    fireEvent.change(input, { target: { value: "Night" } });
    fireEvent.keyDown(input, { key: "Escape" });
    expect(screen.getByText("Mix")).toBeInTheDocument();
  });

  it("a blank name keeps the old one", async () => {
    await renderPage([base()]);
    fireEvent.click(screen.getByRole("button", { name: "Rename playlist" }));
    const input = screen.getByLabelText("Playlist name");
    fireEvent.change(input, { target: { value: " " } });
    fireEvent.blur(input);
    expect(screen.getByText("Mix")).toBeInTheDocument();
  });

  it("a just-created playlist opens with the title already being edited", async () => {
    await renderPage([base({ name: "New playlist" })], makePlayer(), "p", true);
    const input = screen.getByLabelText("Playlist name") as HTMLInputElement;
    expect(document.activeElement).toBe(input);
    expect(input.value).toBe("New playlist");
  });

  it("a playlist opened the normal way shows its title, not a field", async () => {
    await renderPage([base()]);
    expect(screen.queryByLabelText("Playlist name")).toBeNull();
  });

  it("deleting asks first, then removes the playlist and leaves the page", async () => {
    const { onDeleted } = await renderPage([base()]);
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    fireEvent.click(screen.getByRole("button", { name: "Delete playlist" }));
    expect(onDeleted).not.toHaveBeenCalled();
    expect(screen.getByText("Mix")).toBeInTheDocument();
    confirm.mockReturnValue(true);
    fireEvent.click(screen.getByRole("button", { name: "Delete playlist" }));
    expect(onDeleted).toHaveBeenCalledTimes(1);
    expect(screen.getByText("That playlist is gone.")).toBeInTheDocument();
  });

  it("deleting the playlist that is playing stops it first", async () => {
    const player = makePlayer({ playlistId: "p", nowPlayingSongId: "a" });
    await renderPage([base()], player);
    vi.spyOn(window, "confirm").mockReturnValue(true);
    fireEvent.click(screen.getByRole("button", { name: "Delete playlist" }));
    expect(player.stop).toHaveBeenCalledTimes(1);
  });

  it("deleting a playlist that is not playing leaves the player alone", async () => {
    const { player } = await renderPage([base()]);
    vi.spyOn(window, "confirm").mockReturnValue(true);
    fireEvent.click(screen.getByRole("button", { name: "Delete playlist" }));
    expect(player.stop).not.toHaveBeenCalled();
  });

  it("falls back to the placeholder when a song picture fails to load", async () => {
    const { container } = render(<div />);
    expect(container).toBeTruthy();
    await renderPage([base({ songIds: ["a"] })]);
    await waitFor(() => expect(document.querySelector(".playlist-row__image img")).not.toBeNull());
    fireEvent.error(document.querySelector(".playlist-row__image img") as HTMLImageElement);
    expect(document.querySelector(".playlist-row__image img")).toBeNull();
  });

  describe("repeat, queue and saves", () => {
    const saveRows = [
      { path: "C:\\saves\\a-old.json", filename: "a-old.json", song_id: "a", song_name: "Alpha", created: "2026-01-01T00:00:00Z" },
      { path: "C:\\saves\\a-new.json", filename: "a-new.json", song_id: "a", song_name: "Alpha", created: "2026-02-01T00:00:00Z" },
    ];

    it("the repeat button shows the mode and cycles it through the player", async () => {
      const player = makePlayer({ repeat: "all" });
      await renderPage([base()], player);
      const repeat = screen.getByRole("button", { name: "Repeat all" });
      expect(repeat).toHaveAttribute("aria-pressed", "true");
      fireEvent.click(repeat);
      expect(player.toggleRepeat).toHaveBeenCalledTimes(1);
    });

    it("repeat off is not pressed, and repeat one says so", async () => {
      await renderPage([base()]);
      expect(screen.getByRole("button", { name: "Repeat off" })).toHaveAttribute("aria-pressed", "false");
    });

    it("repeat one is named in the button", async () => {
      await renderPage([base()], makePlayer({ repeat: "one" }));
      expect(screen.getByRole("button", { name: "Repeat one" })).toHaveAttribute("aria-pressed", "true");
    });

    it("queue buttons appear on the rows only while this playlist plays", async () => {
      await renderPage([base()]);
      await waitFor(() => expect(screen.getByText("Alpha")).toBeInTheDocument());
      expect(screen.queryByRole("button", { name: "Play Alpha next" })).toBeNull();
    });

    it("play next and add to queue send the song to the player", async () => {
      tauriMocks.listSaves.mockResolvedValue([{ ...saveRows[0], path: "C:\\saves\\b.json", filename: "b.json", song_id: "b" }]);
      const player = makePlayer({ playlistId: "p", nowPlayingSongId: "a" });
      await renderPage([base()], player);
      await screen.findByLabelText("Save for Beta");
      fireEvent.click(screen.getByRole("button", { name: "Play Beta next" }));
      fireEvent.click(screen.getByRole("button", { name: "Add Beta to the queue" }));
      expect(player.playNext).toHaveBeenCalledWith("b");
      expect(player.addToQueue).toHaveBeenCalledWith("b");
    });

    it("queued songs cannot be added when they left the library", async () => {
      await renderPage([base({ songIds: ["gone"] })], makePlayer({ playlistId: "p", nowPlayingSongId: "a" }));
      expect(screen.getByRole("button", { name: "Play song next" })).toBeDisabled();
      expect(screen.getByRole("button", { name: "Add song to the queue" })).toBeDisabled();
    });

    it("lists the queue while it has songs and clears it", async () => {
      const player = makePlayer({ playlistId: "p", nowPlayingSongId: "a", upNext: ["b", "a"] });
      await renderPage([base()], player);
      await waitFor(() => expect(screen.getByText("Up next: Beta, Alpha")).toBeInTheDocument());
      fireEvent.click(screen.getByRole("button", { name: "Clear queue" }));
      expect(player.clearQueue).toHaveBeenCalledTimes(1);
    });

    it("shows no queue line while the queue is empty", async () => {
      await renderPage([base()], makePlayer({ playlistId: "p", nowPlayingSongId: "a" }));
      expect(screen.queryByRole("button", { name: "Clear queue" })).toBeNull();
    });

    it("a song with saves shows which one it plays from and lets you change it", async () => {
      tauriMocks.listSaves.mockResolvedValue(saveRows);
      await renderPage([base({ songIds: ["a"], savePaths: { a: "C:\\saves\\a-old.json" } })]);
      const select = (await screen.findByLabelText("Save for Alpha")) as HTMLSelectElement;
      await waitFor(() => expect(select.value).toBe("C:\\saves\\a-old.json"));
      expect([...select.options].map((o) => o.textContent)).toEqual(["a-new", "a-old"]);
      fireEvent.change(select, { target: { value: "C:\\saves\\a-new.json" } });
      expect((screen.getByLabelText("Save for Alpha") as HTMLSelectElement).value).toBe("C:\\saves\\a-new.json");
    });

    it("a stored save that is gone shows the newest save instead", async () => {
      tauriMocks.listSaves.mockResolvedValue(saveRows);
      await renderPage([base({ songIds: ["a"], savePaths: { a: "C:\\saves\\deleted.json" } })]);
      const select = (await screen.findByLabelText("Save for Alpha")) as HTMLSelectElement;
      expect(select.value).toBe("C:\\saves\\a-new.json");
    });

    it("a song with no saves shows a Needs a save badge instead of a picker", async () => {
      await renderPage([base({ songIds: ["b"] })]);
      await waitFor(() => expect(screen.getByText("Needs a save")).toBeInTheDocument());
      expect(screen.queryByLabelText("Save for Beta")).toBeNull();
      expect(screen.queryByText("Original MIDI")).toBeNull();
      expect(screen.queryByText("From MIDI")).toBeNull();
    });

    it("says how many songs need a save and generates them from a button", async () => {
      tauriMocks.listSaves.mockResolvedValue(saveRows);
      const { player } = await renderPage([base()]);
      await waitFor(() => expect(screen.getByText("1 song needs a save")).toBeInTheDocument());
      fireEvent.click(screen.getByRole("button", { name: "Generate saves" }));
      expect(player.generate).toHaveBeenCalledWith(expect.objectContaining({ id: "p" }), ["a", "b"]);
    });

    it("shows the need as a status banner under the head, not inside it", async () => {
      tauriMocks.listSaves.mockResolvedValue(saveRows);
      await renderPage([base()]);
      const banner = await screen.findByRole("status");
      expect(banner).toHaveTextContent("1 song needs a save");
      expect(within(banner).getByRole("button", { name: "Generate saves" })).toBeInTheDocument();
      expect(document.querySelector(".playlist-page__head")!.contains(banner)).toBe(false);
      const head = document.querySelector(".playlist-page__head")!;
      expect(head.compareDocumentPosition(banner) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      const list = document.querySelector(".playlist-page__list")!;
      expect(banner.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it("shows no banner when every song has a save", async () => {
      tauriMocks.listSaves.mockResolvedValue([...saveRows, { ...saveRows[0], path: "C:\\saves\\b.json", filename: "b.json", song_id: "b" }]);
      await renderPage([base({ songIds: ["a", "b"] })]);
      await screen.findByLabelText("Save for Beta");
      expect(screen.queryByRole("status")).toBeNull();
    });

    it("counts several songs in the plural", async () => {
      await renderPage([base({ songIds: ["a", "b"] })]);
      await waitFor(() => expect(screen.getByText("2 songs need a save")).toBeInTheDocument());
    });

    it("shows no badge and no button when every song has a save", async () => {
      tauriMocks.listSaves.mockResolvedValue([...saveRows, { ...saveRows[0], path: "C:\\saves\\b.json", filename: "b.json", song_id: "b" }]);
      await renderPage([base({ songIds: ["a", "b"] })]);
      await screen.findByLabelText("Save for Beta");
      expect(screen.queryByText("Needs a save")).toBeNull();
      expect(screen.queryByRole("button", { name: "Generate saves" })).toBeNull();
    });

    it("does not call songs unsaved before the saves have loaded", async () => {
      tauriMocks.listSaves.mockReturnValue(new Promise(() => {}));
      await renderPage([base({ songIds: ["a"] })]);
      expect(screen.queryByText("Needs a save")).toBeNull();
      expect(screen.queryByRole("button", { name: "Generate saves" })).toBeNull();
    });

    it("a song that needs a save cannot be queued", async () => {
      await renderPage([base({ songIds: ["b"] })], makePlayer({ playlistId: "p", nowPlayingSongId: "a" }));
      await waitFor(() => expect(screen.getByText("Needs a save")).toBeInTheDocument());
      expect(screen.getByRole("button", { name: "Play Beta next" })).toBeDisabled();
      expect(screen.getByRole("button", { name: "Add Beta to the queue" })).toBeDisabled();
    });

    it("adding songs gives each its newest save", async () => {
      tauriMocks.listSaves.mockResolvedValue(saveRows);
      await renderPage([base({ songIds: ["b"] })]);
      await waitFor(() => expect(screen.getByText("Beta")).toBeInTheDocument());
      fireEvent.click(screen.getByRole("button", { name: "Add songs" }));
      fireEvent.click(screen.getByLabelText("Alpha"));
      fireEvent.click(screen.getByRole("button", { name: "Add 1" }));
      const select = (await screen.findByLabelText("Save for Alpha")) as HTMLSelectElement;
      await waitFor(() => expect(select.value).toBe("C:\\saves\\a-new.json"));
    });
  });
});
