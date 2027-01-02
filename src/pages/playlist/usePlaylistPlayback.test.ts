import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { usePlaylistPlayback } from "./usePlaylistPlayback";
import type { Playlist } from "./playlists";
import type { SongFolder } from "../../lib/tauri";

const generation = vi.hoisted(() => ({
  begin: vi.fn(() => Promise.resolve()),
  cancel: vi.fn(),
  abort: vi.fn(),
  refresh: vi.fn(),
  handleFlowFinish: vi.fn(() => false),
  options: null as null | { onComplete: (playlistId: string, playAfter: { songIds: string[]; startSongId: string | null } | null) => void },
}));

vi.mock("./useSaveGeneration", () => ({
  useSaveGeneration: (options: NonNullable<typeof generation.options>) => {
    generation.options = options;
    return {
      job: null,
      awaitingFlow: false,
      progress: null,
      begin: generation.begin,
      cancel: generation.cancel,
      abort: generation.abort,
      refresh: generation.refresh,
      handleFlowFinish: generation.handleFlowFinish,
    };
  },
}));

const playlist: Playlist = { id: "p", name: "Mix", songIds: ["a", "s", "n"], shuffle: false };
const folders: SongFolder[] = [
  { song_id: "a", name: "Alpha", midi_path: "C:\\a.mid", source: "midi" },
  { song_id: "s", name: "Sheet", midi_path: null, source: "text_sheet" },
  { song_id: "n", name: "Nine", midi_path: "C:\\n.mid", source: "midi" },
];

interface SaveRow {
  path: string;
  filename: string;
  song_id: string;
  created: string;
}

const row = (songId: string, name: string, created = "2026-01-01T00:00:00Z"): SaveRow => ({
  path: `C:\\saves\\${name}.json`,
  filename: `${name}.json`,
  song_id: songId,
  created,
});

interface SetupOptions {
  playlists?: Playlist[];
  saves?: SaveRow[];
  saveDirFails?: boolean;
  foldersFail?: boolean;
}

function setup({ playlists = [playlist], saves = [], saveDirFails = false, foldersFail = false }: SetupOptions = {}) {
  const engine = {
    finishedCount: 0,
    fileName: "",
    midiFilePath: null as string | null,
    sheetSongId: null as string | null,
    tracks: [],
    hasCompiledNotes: false,
    hasCompiledPedal: false,
    isSaving: false,
    resumeSave: vi.fn((_path: string, label: string): Promise<boolean | void> => {
      engine.fileName = label;
      engine.midiFilePath = "";
      return Promise.resolve();
    }),
    save: vi.fn(),
    loadFile: vi.fn(),
    loadTranslatedSheet: vi.fn(),
    ensureNotes: vi.fn(() => Promise.resolve(true)),
    generatePedal: vi.fn(),
  };
  const loadFlow = { expect: vi.fn(), dismiss: vi.fn(), label: vi.fn(), active: false };
  const requestPlay = vi.fn();
  const appendLog = vi.fn();
  const setSongSave = vi.fn();
  const getSaveDir = vi.fn(() => (saveDirFails ? Promise.reject(new Error("no dir")) : Promise.resolve("C:\\saves")));
  const listSaves = vi.fn(() => Promise.resolve(saves));
  const view = renderHook(() =>
    usePlaylistPlayback({
      engine: { ...engine } as never,
      loadFlow,
      requestPlay,
      appendLog,
      folders: {
        listSongFolders: () => (foldersFail ? Promise.reject(new Error("no folders")) : Promise.resolve(folders)),
        getSongSheet: vi.fn(),
      },
      playlists: { playlists, setSongSave },
      saves: { getSaveDir, listSaves } as never,
    }),
  );
  return { engine, appendLog, setSongSave, requestPlay, ...view };
}

async function flush() {
  await act(async () => {
    for (let i = 0; i < 6; i += 1) await Promise.resolve();
  });
}

const allSaved = [row("a", "a1"), row("s", "s1"), row("n", "n1")];

beforeEach(() => {
  generation.begin.mockClear();
  generation.options = null;
});

describe("usePlaylistPlayback playing saves", () => {
  it("starting resumes the first song's save and never loads a MIDI", async () => {
    const { result, engine } = setup({ saves: allSaved });
    await act(async () => result.current.start(playlist, ["a", "s", "n"]));
    await flush();
    expect(engine.resumeSave).toHaveBeenCalledWith("C:\\saves\\a1.json", "a1");
    expect(engine.loadFile).not.toHaveBeenCalled();
    expect(result.current.nowPlayingSongId).toBe("a");
    expect(result.current.prompt).toBeNull();
  });

  it("a stored save is resumed even when a newer one exists", async () => {
    const stored: Playlist = { ...playlist, savePaths: { a: "C:\\saves\\a1.json" } };
    const { result, engine } = setup({ playlists: [stored], saves: [row("a", "a1"), row("a", "a2", "2026-03-01T00:00:00Z"), row("s", "s1"), row("n", "n1")] });
    await act(async () => result.current.start(stored, ["a"]));
    await flush();
    expect(engine.resumeSave).toHaveBeenCalledWith("C:\\saves\\a1.json", "a1");
  });

  it("a stored save that is gone is replaced by the newest one and remembered", async () => {
    const gone: Playlist = { ...playlist, savePaths: { a: "C:\\saves\\deleted.json" } };
    const { result, engine, setSongSave } = setup({ playlists: [gone], saves: [row("a", "a2", "2026-03-01T00:00:00Z")] });
    await act(async () => result.current.start(gone, ["a"]));
    await flush();
    expect(engine.resumeSave).toHaveBeenCalledWith("C:\\saves\\a2.json", "a2");
    expect(setSongSave).toHaveBeenCalledWith("p", "a", "C:\\saves\\a2.json");
  });

  it("a song whose only save vanished after the prompt is logged and never loaded raw", async () => {
    const { result, engine, appendLog } = setup({ saves: allSaved });
    await act(async () => result.current.start(playlist, ["a"]));
    await flush();
    engine.resumeSave.mockClear();
    await act(async () => generation.options!.onComplete("p", { songIds: ["zzz"], startSongId: null }));
    await flush();
    expect(engine.resumeSave).not.toHaveBeenCalled();
    expect(engine.loadFile).not.toHaveBeenCalled();
    expect(appendLog).toHaveBeenCalledWith(expect.stringContaining("no save"));
  });

  it("a resumed save counts as loaded, so its finish moves on", async () => {
    const { result, engine, rerender } = setup({ saves: allSaved });
    await act(async () => result.current.start(playlist, ["a", "s"]));
    await flush();
    engine.finishedCount = 1;
    rerender();
    await flush();
    expect(result.current.nowPlayingSongId).toBe("s");
  });

  it("a finish of some other song leaves the playlist where it is", async () => {
    const { result, engine, rerender } = setup({ saves: allSaved });
    await act(async () => result.current.start(playlist, ["a", "s"]));
    await flush();
    engine.fileName = "something else";
    engine.finishedCount = 1;
    rerender();
    await flush();
    expect(result.current.nowPlayingSongId).toBe("a");
  });

  it("asks the app to play once the save is loaded", async () => {
    const { result, requestPlay } = setup({ saves: allSaved });
    await act(async () => result.current.start(playlist, ["a"]));
    await flush();
    expect(requestPlay).toHaveBeenCalledTimes(1);
  });

  it("a resume the engine reports as failed is logged, skipped and not played", async () => {
    const { result, engine, appendLog, requestPlay } = setup({ saves: allSaved });
    engine.resumeSave.mockResolvedValueOnce(false);
    await act(async () => result.current.start(playlist, ["a", "s"]));
    await flush();
    expect(appendLog).toHaveBeenCalledWith("Could not resume the save for the playlist song: a1");
    expect(result.current.nowPlayingSongId).toBe("s");
    expect(requestPlay).toHaveBeenCalledTimes(1);
  });

  it("a song with no save is skipped and the rest plays", async () => {
    const { result, engine } = setup({ saves: [row("s", "s1")] });
    await act(async () => result.current.start(playlist, ["a", "s"], "s"));
    await act(async () => result.current.playSavedOnly());
    await flush();
    expect(engine.resumeSave).toHaveBeenCalledWith("C:\\saves\\s1.json", "s1");
  });

  it("a resume that throws is logged", async () => {
    const { result, engine, appendLog } = setup({ saves: allSaved });
    engine.resumeSave.mockRejectedValueOnce(new Error("corrupt"));
    await act(async () => result.current.start(playlist, ["a"]));
    await flush();
    expect(appendLog).toHaveBeenCalledWith("Failed to load the playlist song: Error: corrupt");
  });
});

describe("usePlaylistPlayback songs without a save", () => {
  it("asks instead of playing when some songs have no save, naming them", async () => {
    const { result, engine } = setup({ saves: [row("a", "a1")] });
    await act(async () => result.current.start(playlist, ["a", "s", "n"], "n"));
    await flush();
    expect(engine.resumeSave).not.toHaveBeenCalled();
    expect(generation.begin).not.toHaveBeenCalled();
    expect(result.current.prompt).toEqual({
      playlistId: "p",
      missing: [
        { songId: "s", name: "Sheet" },
        { songId: "n", name: "Nine" },
      ],
      withSaves: ["a"],
      allSongIds: ["a", "s", "n"],
      startSongId: "n",
    });
  });

  it("asks when no song has a save", async () => {
    const { result } = setup({ saves: [] });
    await act(async () => result.current.start(playlist, ["a", "s"]));
    expect(result.current.prompt?.withSaves).toEqual([]);
    expect(result.current.prompt?.missing).toHaveLength(2);
  });

  it("treats an unreadable save folder as no saves at all", async () => {
    const { result } = setup({ saveDirFails: true });
    await act(async () => result.current.start(playlist, ["a"]));
    expect(result.current.prompt?.missing).toEqual([{ songId: "a", name: "Alpha" }]);
  });

  it("names songs it cannot find in the library with a generic name", async () => {
    const { result } = setup({ foldersFail: true });
    await act(async () => result.current.start(playlist, ["a"]));
    expect(result.current.prompt?.missing).toEqual([{ songId: "a", name: "Unknown song" }]);
  });

  it("does not ask for an empty playlist and starts nothing", async () => {
    const { result } = setup();
    await act(async () => result.current.start(playlist, []));
    expect(result.current.prompt).toBeNull();
    expect(result.current.nowPlayingSongId).toBeNull();
  });

  it("setting up begins generation for the missing songs only, then plays them all afterwards", async () => {
    const { result } = setup({ saves: [row("a", "a1")] });
    await act(async () => result.current.start(playlist, ["a", "s", "n"], "a"));
    await act(async () => result.current.confirmPrompt());
    expect(generation.begin).toHaveBeenCalledWith("p", ["s", "n"], { songIds: ["a", "s", "n"], startSongId: "a" });
    expect(result.current.prompt).toBeNull();
  });

  it("playing only the saved songs starts the queue without the others", async () => {
    const { result, engine } = setup({ saves: [row("a", "a1")] });
    await act(async () => result.current.start(playlist, ["a", "s", "n"], "a"));
    await act(async () => result.current.playSavedOnly());
    await flush();
    expect(engine.resumeSave).toHaveBeenCalledWith("C:\\saves\\a1.json", "a1");
    expect(result.current.prompt).toBeNull();
    expect(result.current.hasNext).toBe(false);
  });

  it("playing only the saved songs forgets a start song that has no save", async () => {
    const { result } = setup({ saves: [row("a", "a1")] });
    await act(async () => result.current.start(playlist, ["a", "s"], "s"));
    await act(async () => result.current.playSavedOnly());
    await flush();
    expect(result.current.nowPlayingSongId).toBe("a");
  });

  it("cancelling the prompt plays nothing", async () => {
    const { result, engine } = setup({ saves: [row("a", "a1")] });
    await act(async () => result.current.start(playlist, ["a", "s"]));
    act(() => result.current.dismissPrompt());
    expect(result.current.prompt).toBeNull();
    expect(engine.resumeSave).not.toHaveBeenCalled();
    expect(generation.begin).not.toHaveBeenCalled();
  });

  it("generate saves begins straight away for the songs that need one", async () => {
    const { result } = setup({ saves: [row("a", "a1")] });
    await act(async () => result.current.generate(playlist, ["a", "s", "n"]));
    expect(generation.begin).toHaveBeenCalledWith("p", ["s", "n"], null);
    expect(result.current.prompt).toBeNull();
  });

  it("generate saves does nothing when every song has a save", async () => {
    const { result } = setup({ saves: allSaved });
    await act(async () => result.current.generate(playlist, ["a", "s", "n"]));
    expect(generation.begin).not.toHaveBeenCalled();
  });

  it("when generation completes the playlist starts from the saves that were made", async () => {
    const { result, engine } = setup({ saves: allSaved });
    await act(async () => generation.options!.onComplete("p", { songIds: ["n", "a"], startSongId: "a" }));
    await flush();
    expect(engine.resumeSave).toHaveBeenCalledWith("C:\\saves\\a1.json", "a1");
    expect(result.current.nowPlayingSongId).toBe("a");
  });

  it("when generation completes with nothing to play nothing starts", async () => {
    const { result, engine } = setup({ saves: allSaved });
    await act(async () => generation.options!.onComplete("p", null));
    expect(engine.resumeSave).not.toHaveBeenCalled();
    expect(result.current.nowPlayingSongId).toBeNull();
  });

  it("when generation completes for a playlist that was deleted nothing starts", async () => {
    const { engine } = setup({ saves: allSaved });
    await act(async () => generation.options!.onComplete("gone", { songIds: ["a"], startSongId: null }));
    expect(engine.resumeSave).not.toHaveBeenCalled();
  });
});
