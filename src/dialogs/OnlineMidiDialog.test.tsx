import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { OnlineMidiDialog } from "./OnlineMidiDialog";

type Handler = (payload: unknown) => void;

const tauri = vi.hoisted(() => ({
  handlers: new Map<string, Handler>(),
  unlisten: vi.fn(),
  openOnlineMidi: vi.fn(),
  onEvent: vi.fn(),
}));

vi.mock("../lib/tauri", () => ({
  openOnlineMidi: tauri.openOnlineMidi,
  onEvent: tauri.onEvent,
}));

function song(id: string, name: string) {
  return { song_id: id, name, midi_path: `C:/midi/${name}.mid`, source: "midi", origin: { url: "https://musescore.com/user/1/scores/2", author: "Jane" } };
}

function emit(name: string, payload: unknown) {
  act(() => tauri.handlers.get(name)!(payload));
}

function open() {
  const onClose = vi.fn();
  const onOpenSong = vi.fn();
  render(<OnlineMidiDialog onClose={onClose} onOpenSong={onOpenSong} />);
  return { onClose, onOpenSong };
}

beforeEach(() => {
  tauri.handlers.clear();
  tauri.unlisten.mockReset();
  tauri.openOnlineMidi.mockReset().mockResolvedValue(undefined);
  tauri.onEvent.mockReset().mockImplementation(async (name: string, handler: Handler) => {
    tauri.handlers.set(name, handler);
    return tauri.unlisten;
  });
});

describe("OnlineMidiDialog", () => {
  it("warns that a new browser window will open on MuseScore", () => {
    open();
    expect(screen.getByText(/new browser window will open on MuseScore/)).toBeInTheDocument();
  });

  it("has no search box, the search happens on the MuseScore site", () => {
    open();
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("shows the notices: authors own their scores, MuseScore is not involved, dl-librescore is credited, author and link are kept", () => {
    open();
    expect(screen.getByText(/Scores belong to their authors/)).toBeInTheDocument();
    expect(screen.getByText(/not an official MuseScore product/)).toBeInTheDocument();
    expect(screen.getByText(/dl-librescore by LibreScore/)).toBeInTheDocument();
    expect(screen.getByText(/keeps the author and the MuseScore link/)).toBeInTheDocument();
  });

  it("Continue opens MuseScore and tells what to do next", async () => {
    open();
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    await waitFor(() => expect(tauri.openOnlineMidi).toHaveBeenCalledTimes(1));
    expect(await screen.findByText(/Download MIDI to HuMidi/)).toBeInTheDocument();
  });

  it("does not open anything before Continue is pressed", () => {
    open();
    expect(tauri.openOnlineMidi).not.toHaveBeenCalled();
  });

  it("shows the reason when MuseScore cannot be opened", async () => {
    tauri.openOnlineMidi.mockRejectedValue("Choose a MIDI folder in Settings before downloading MIDI.");
    open();
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Choose a MIDI folder in Settings before downloading MIDI.");
  });

  it("falls back to a general message when the error has no text", async () => {
    tauri.openOnlineMidi.mockRejectedValue(new Error("x"));
    open();
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("MuseScore could not be opened.");
  });

  it("lists each song added to the library and opens it on request", async () => {
    const { onClose, onOpenSong } = open();
    await waitFor(() => expect(tauri.handlers.has("online-midi-added")).toBe(true));
    emit("online-midi-added", song("s1", "Canon in D"));
    emit("online-midi-added", song("s2", "Clair de Lune"));
    expect(screen.getByText("Canon in D")).toBeInTheDocument();
    expect(screen.getByText("Clair de Lune")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Open Canon in D" }));
    expect(onOpenSong).toHaveBeenCalledWith("s1");
    expect(onClose).toHaveBeenCalled();
  });

  it("shows a failed download and clears it when the next song is added", async () => {
    open();
    await waitFor(() => expect(tauri.handlers.has("online-midi-failed")).toBe(true));
    emit("online-midi-failed", "The MIDI could not be saved.");
    expect(screen.getByRole("alert")).toHaveTextContent("The MIDI could not be saved.");
    emit("online-midi-added", song("s1", "Canon in D"));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("stops listening when it closes", async () => {
    const { unmount } = render(<OnlineMidiDialog onClose={vi.fn()} onOpenSong={vi.fn()} />);
    await waitFor(() => expect(tauri.handlers.size).toBe(2));
    unmount();
    await waitFor(() => expect(tauri.unlisten).toHaveBeenCalledTimes(2));
  });

  it("closes with the Cancel button", () => {
    const { onClose } = open();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onClose).toHaveBeenCalled();
  });
});
