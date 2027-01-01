import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AddToPlaylistDialog } from "./AddToPlaylistDialog";
import { PLAYLISTS_KEY, PlaylistsProvider, usePlaylists } from "../state/PlaylistsContext";

const tauriMocks = vi.hoisted(() => ({
  isTauri: vi.fn(() => true),
  loadAppConfig: vi.fn<() => Promise<Record<string, unknown>>>(),
  saveAppConfig: vi.fn(() => Promise.resolve()),
  getSaveDir: vi.fn(),
  listSaves: vi.fn(),
}));
vi.mock("../lib/tauri", () => tauriMocks);

function Probe() {
  const { playlists } = usePlaylists();
  return <output data-testid="state">{JSON.stringify(playlists)}</output>;
}

async function open(playlists: unknown[], onClose = vi.fn()) {
  tauriMocks.loadAppConfig.mockResolvedValue({ [PLAYLISTS_KEY]: playlists });
  render(
    <PlaylistsProvider>
      <AddToPlaylistDialog songId="s1" songName="Moonlight" onClose={onClose} />
      <Probe />
    </PlaylistsProvider>,
  );
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
  return onClose;
}

const state = () => JSON.parse(screen.getByTestId("state").textContent ?? "[]");

beforeEach(() => {
  tauriMocks.loadAppConfig.mockReset();
  tauriMocks.getSaveDir.mockReset().mockResolvedValue("dir");
  tauriMocks.listSaves.mockReset().mockResolvedValue([
    { path: "C:\\saves\\m.json", filename: "m.json", song_id: "s1", song_name: "Moonlight", created: "2026-01-01T00:00:00Z" },
  ]);
});

describe("AddToPlaylistDialog", () => {
  it("is titled with the song and lists the playlists", async () => {
    await open([
      { id: "p1", name: "Night", songIds: [], shuffle: false },
      { id: "p2", name: "Day", songIds: [], shuffle: false },
    ]);
    expect(screen.getByText("Add Moonlight to a playlist")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Night" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Day" })).toBeInTheDocument();
  });

  it("says so when there are no playlists yet", async () => {
    await open([]);
    expect(screen.getByText("No playlists yet.")).toBeInTheDocument();
  });

  it("picking a playlist adds the song with its newest save", async () => {
    await open([{ id: "p1", name: "Night", songIds: [], shuffle: false }]);
    fireEvent.click(screen.getByRole("button", { name: "Night" }));
    await waitFor(() => expect(state()[0].savePaths).toEqual({ s1: "C:\\saves\\m.json" }));
    expect(state()[0].songIds).toEqual(["s1"]);
  });

  it("a playlist that already has the song is marked and cannot be picked again", async () => {
    await open([{ id: "p1", name: "Night", songIds: ["s1"], shuffle: false }]);
    expect(screen.getByRole("button", { name: "Night" })).toBeDisabled();
    expect(screen.getByText("Added")).toBeInTheDocument();
  });

  it("a playlist flips to added once the song is picked into it", async () => {
    await open([{ id: "p1", name: "Night", songIds: [], shuffle: false }]);
    fireEvent.click(screen.getByRole("button", { name: "Night" }));
    expect(screen.getByRole("button", { name: "Night" })).toBeDisabled();
  });

  it("New playlist creates one at once with the default name, holding the song and its newest save", async () => {
    await open([]);
    fireEvent.click(screen.getByRole("button", { name: "New playlist" }));
    expect(screen.queryByLabelText("Playlist name")).toBeNull();
    await waitFor(() => expect(state()).toHaveLength(1));
    expect(state()[0].name).toBe("New playlist");
    expect(state()[0].songIds).toEqual(["s1"]);
    await waitFor(() => expect(state()[0].savePaths).toEqual({ s1: "C:\\saves\\m.json" }));
  });

  it("a second New playlist gets the next default name", async () => {
    await open([{ id: "p1", name: "New playlist", songIds: [], shuffle: false }]);
    const buttons = screen.getAllByRole("button", { name: "New playlist" });
    fireEvent.click(buttons[buttons.length - 1]);
    await waitFor(() => expect(state()).toHaveLength(2));
    expect(state()[1].name).toBe("New playlist 2");
  });

  it("Done closes it", async () => {
    const onClose = await open([]);
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
