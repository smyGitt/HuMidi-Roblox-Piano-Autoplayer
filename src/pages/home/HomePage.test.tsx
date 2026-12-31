import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { HomePage } from "./HomePage";

const tauri = vi.hoisted(() => ({
  isTauri: vi.fn(() => true),
  getSaveDir: vi.fn(async () => "C:/saves"),
  listSaves: vi.fn(),
  listSongFolders: vi.fn(),
  getSongThumbnails: vi.fn(),
}));

vi.mock("../../lib/tauri", () => tauri);

vi.mock("../../state/PlaybackEngineContext", () => ({
  usePlaybackEngine: () => ({ saveCount: 0 }),
}));

function summary(songId: string, songName: string, lastAccessed: string) {
  return { path: `C:/saves/${songId}-${lastAccessed}.json`, song_id: songId, song_name: songName, last_accessed: lastAccessed };
}

function renderHome() {
  const handlers = { onOpenSong: vi.fn(), onBrowseLibrary: vi.fn(), onNewFromText: vi.fn() };
  render(<HomePage {...handlers} />);
  return handlers;
}

beforeEach(() => {
  tauri.isTauri.mockReturnValue(true);
  tauri.listSaves.mockReset().mockResolvedValue([]);
  tauri.listSongFolders.mockReset().mockResolvedValue([]);
  tauri.getSongThumbnails.mockReset().mockResolvedValue({});
});

describe("HomePage", () => {
  it("greets the user and offers the two quick actions", () => {
    const handlers = renderHome();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toMatch(/^Good (morning|afternoon|evening)$/);
    fireEvent.click(screen.getByRole("button", { name: "Browse library" }));
    fireEvent.click(screen.getByRole("button", { name: "New from text sheet" }));
    expect(handlers.onBrowseLibrary).toHaveBeenCalledTimes(1);
    expect(handlers.onNewFromText).toHaveBeenCalledTimes(1);
  });

  it("shows an empty state instead of the row when nothing has been played", async () => {
    renderHome();
    expect(await screen.findByText("Nothing played yet. Songs you play show up here.")).toBeTruthy();
    expect(screen.queryByRole("list", { name: "Recently played" })).toBeNull();
    expect(screen.getByRole("heading", { name: "Recently played" })).toBeTruthy();
  });

  it("lists songs newest first with their pictures and opens one on click", async () => {
    tauri.listSaves.mockResolvedValue([
      summary("a", "Etude", "2026-01-01T10:00:00+00:00"),
      summary("b", "Nocturne", "2026-02-01T10:00:00+00:00"),
    ]);
    tauri.getSongThumbnails.mockResolvedValue({ a: "asset://a.png" });
    const handlers = renderHome();
    const list = await screen.findByRole("list", { name: "Recently played" });
    const items = within(list).getAllByRole("listitem");
    expect(items.map((item) => within(item).getByTestId("recent-name").textContent)).toEqual(["Nocturne", "Etude"]);
    expect(items[1].querySelector("img")?.getAttribute("src")).toBe("asset://a.png");
    expect(items[0].querySelector("img")).toBeNull();
    fireEvent.click(within(list).getByRole("button", { name: "Etude" }));
    expect(handlers.onOpenSong).toHaveBeenCalledWith("a");
  });

  it("uses the folder name for a renamed song", async () => {
    tauri.listSaves.mockResolvedValue([summary("a", "Old", "2026-01-01T10:00:00+00:00")]);
    tauri.listSongFolders.mockResolvedValue([{ song_id: "a", name: "Renamed", midi_path: null }]);
    renderHome();
    expect(await screen.findByRole("button", { name: "Renamed" })).toBeTruthy();
  });

  it("shows the empty state when the library cannot be read", async () => {
    tauri.getSaveDir.mockRejectedValueOnce(new Error("no dir"));
    renderHome();
    expect(await screen.findByText("Nothing played yet. Songs you play show up here.")).toBeTruthy();
  });

  it("does not touch the library outside the desktop app", async () => {
    tauri.isTauri.mockReturnValue(false);
    renderHome();
    await waitFor(() => expect(screen.getByText("Nothing played yet. Songs you play show up here.")).toBeTruthy());
    expect(tauri.listSaves).not.toHaveBeenCalled();
  });
});
