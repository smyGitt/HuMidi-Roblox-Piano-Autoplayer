import { act, renderHook, waitFor } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { useSaveGeneration } from "./useSaveGeneration";
import type { SongFolder } from "../../lib/tauri";

const TRACKS = [
  { index: 0, name: "R", note_count: 5, instrument_name: "Piano", is_drum: false },
  { index: 1, name: "L", note_count: 5, instrument_name: "Piano", is_drum: false },
];
const folders: SongFolder[] = [
  { song_id: "a", name: "Alpha", midi_path: "C:\\a.mid", source: "midi" },
  { song_id: "b", name: "Beta", midi_path: "C:\\b.mid", source: "midi" },
  { song_id: "s", name: "Sheet", midi_path: null, source: "text_sheet" },
  { song_id: "s2", name: "Sheet Two", midi_path: null, source: "text_sheet" },
  { song_id: "bad", name: "Broken", midi_path: "C:\\bad.mid", source: "midi" },
];
const CHOSEN = [{ index: 0, role: "Right Hand" as const }];

interface SetupOptions {
  saveFails?: string[];
  failNotes?: boolean;
}

function setup({ saveFails = [], failNotes = false }: SetupOptions = {}) {
  const calls: string[] = [];
  const recompileFlags: boolean[] = [];
  let running = 0;
  let overlap = 0;
  const loadFlow = { expect: vi.fn(), dismiss: vi.fn(), label: vi.fn(), active: true };
  const setSongSave = vi.fn();
  const appendLog = vi.fn();
  const onComplete = vi.fn();

  async function op<T>(name: string, body: () => T): Promise<T> {
    calls.push(name);
    running += 1;
    overlap = Math.max(overlap, running);
    await Promise.resolve();
    try {
      return body();
    } finally {
      running -= 1;
    }
  }

  const hook = renderHook(() => {
    const [tracks, setTracks] = useState<typeof TRACKS>([]);
    const [midiFilePath, setMidiFilePath] = useState("");
    const [sheetSongId, setSheetSongId] = useState<string | null>(null);
    const [hasCompiledNotes, setHasCompiledNotes] = useState(false);
    const [hasCompiledPedal, setHasCompiledPedal] = useState(false);
    const engine = {
      tracks,
      midiFilePath,
      sheetSongId,
      hasCompiledNotes,
      hasCompiledPedal,
      isSaving: false,
      loadFile: (path: string) =>
        op(`load:${path}`, () => {
          setMidiFilePath(path);
          setSheetSongId(null);
          setHasCompiledNotes(false);
          setHasCompiledPedal(false);
          if (!path.includes("bad")) setTracks([...TRACKS]);
        }),
      loadTranslatedSheet: (_text: string, _bpm: number, songId: string) =>
        op(`sheet:${songId}`, () => {
          setMidiFilePath("");
          setSheetSongId(songId);
          setHasCompiledNotes(true);
          setHasCompiledPedal(true);
        }),
      ensureNotes: (selection: { index: number; role: string }[], recompileIfDirty: boolean) =>
        op(`confirm:${selection.map((s) => `${s.index}${s.role}`).join("+")}`, () => {
          recompileFlags.push(recompileIfDirty);
          if (failNotes) return false;
          setHasCompiledNotes(true);
          return true;
        }),
      generatePedal: () => op("pedal", () => setHasCompiledPedal(true)),
      save: () =>
        op(`save:${midiFilePath || sheetSongId}`, () => {
          const id = midiFilePath || sheetSongId;
          return saveFails.includes(String(id)) ? { error: "disk full" } : { path: `C:\\saves\\${String(id).replace(/\W/g, "")}.json` };
        }),
    };
    return useSaveGeneration({
      engine,
      loadFlow,
      folders: {
        listSongFolders: () => Promise.resolve(folders),
        getSongSheet: () => Promise.resolve({ text: "abc", bpm: 90 }),
      },
      setSongSave,
      appendLog,
      onComplete,
    });
  });
  return { ...hook, calls, recompileFlags, loadFlow, setSongSave, appendLog, onComplete, overlap: () => overlap };
}

async function settled(fn: () => void) {
  await waitFor(fn);
}

describe("useSaveGeneration", () => {
  it("does nothing for an empty list", async () => {
    const t = setup();
    await act(async () => t.result.current.begin("p", [], null));
    expect(t.result.current.job).toBeNull();
    expect(t.calls).toEqual([]);
  });

  it("sends the first MIDI song through the load flow, then saves it and reports completion", async () => {
    const t = setup();
    await act(async () => t.result.current.begin("p", ["a"], { songIds: ["a"], startSongId: "a" }));
    await settled(() => expect(t.result.current.awaitingFlow).toBe(true));
    expect(t.loadFlow.expect).toHaveBeenCalledTimes(1);
    expect(t.calls).toEqual(["load:C:\\a.mid"]);
    let taken = false;
    await act(async () => {
      taken = t.result.current.handleFlowFinish(CHOSEN);
    });
    expect(taken).toBe(true);
    await settled(() => expect(t.onComplete).toHaveBeenCalledTimes(1));
    expect(t.calls).toEqual(["load:C:\\a.mid", "confirm:0Right Hand", "pedal", "save:C:\\a.mid"]);
    expect(t.setSongSave).toHaveBeenCalledWith("p", "a", "C:\\saves\\Camid.json");
    expect(t.onComplete).toHaveBeenCalledWith("p", { songIds: ["a"], startSongId: "a" });
    expect(t.result.current.job).toBeNull();
  });

  it("asks the engine to reuse notes already compiled in the flow, recompiling only when the settings changed", async () => {
    const t = setup();
    await act(async () => t.result.current.begin("p", ["a"], { songIds: ["a"], startSongId: "a" }));
    await settled(() => expect(t.result.current.awaitingFlow).toBe(true));
    await act(async () => {
      t.result.current.handleFlowFinish(CHOSEN);
    });
    await settled(() => expect(t.onComplete).toHaveBeenCalledTimes(1));
    expect(t.recompileFlags).toEqual([true]);
  });

  it("skips a song whose notes could not be compiled and logs why", async () => {
    const t = setup({ failNotes: true });
    await act(async () => t.result.current.begin("p", ["a"], { songIds: ["a"], startSongId: "a" }));
    await settled(() => expect(t.result.current.awaitingFlow).toBe(true));
    await act(async () => {
      t.result.current.handleFlowFinish(CHOSEN);
    });
    await settled(() => expect(t.onComplete).toHaveBeenCalledTimes(1));
    expect(t.calls).not.toContain("pedal");
    expect(t.setSongSave).not.toHaveBeenCalled();
    expect(t.appendLog).toHaveBeenCalledWith(expect.stringContaining("the notes could not be compiled"));
  });

  it("reuses the first song's part roles for the others without opening the flow again", async () => {
    const t = setup();
    await act(async () => t.result.current.begin("p", ["a", "b"], null));
    await settled(() => expect(t.result.current.awaitingFlow).toBe(true));
    await act(async () => {
      t.result.current.handleFlowFinish(CHOSEN);
    });
    await settled(() => expect(t.onComplete).toHaveBeenCalledTimes(1));
    expect(t.loadFlow.expect).toHaveBeenCalledTimes(1);
    expect(t.calls.filter((c) => c.startsWith("confirm"))).toEqual(["confirm:0Right Hand", "confirm:0Right Hand"]);
    expect(t.setSongSave.mock.calls.map((c) => c[1])).toEqual(["a", "b"]);
    expect(t.onComplete).toHaveBeenCalledWith("p", null);
  });

  it("generates text sheet songs without any flow", async () => {
    const t = setup();
    await act(async () => t.result.current.begin("p", ["s"], null));
    await settled(() => expect(t.onComplete).toHaveBeenCalledTimes(1));
    expect(t.loadFlow.expect).not.toHaveBeenCalled();
    expect(t.calls).toEqual(["sheet:s", "save:s"]);
    expect(t.setSongSave).toHaveBeenCalledWith("p", "s", "C:\\saves\\s.json");
  });

  it("uses the flow for the first MIDI song even when a sheet comes earlier in the list", async () => {
    const t = setup();
    await act(async () => t.result.current.begin("p", ["s", "a"], null));
    await settled(() => expect(t.result.current.awaitingFlow).toBe(true));
    expect(t.calls[0]).toBe("load:C:\\a.mid");
  });

  it("logs a song that cannot be read, leaves it without a save and carries on", async () => {
    const t = setup();
    await act(async () => t.result.current.begin("p", ["s", "bad"], { songIds: ["s", "bad"], startSongId: null }));
    await settled(() => expect(t.loadFlow.dismiss).toHaveBeenCalled());
    await settled(() => expect(t.onComplete).toHaveBeenCalledTimes(1));
    expect(t.appendLog).toHaveBeenCalledWith(expect.stringContaining("Broken"));
    expect(t.setSongSave.mock.calls.map((c) => c[1])).toEqual(["s"]);
    expect(t.onComplete).toHaveBeenCalledWith("p", { songIds: ["s"], startSongId: null });
  });

  it("logs a save that fails and carries on with the rest", async () => {
    const t = setup({ saveFails: ["s"] });
    await act(async () => t.result.current.begin("p", ["s"], null));
    await settled(() => expect(t.onComplete).toHaveBeenCalledTimes(1));
    expect(t.appendLog).toHaveBeenCalledWith(expect.stringContaining("disk full"));
    expect(t.setSongSave).not.toHaveBeenCalled();
  });

  it("fails a song that is not in the library", async () => {
    const t = setup();
    await act(async () => t.result.current.begin("p", ["ghost"], { songIds: ["ghost"], startSongId: null }));
    await settled(() => expect(t.onComplete).toHaveBeenCalledTimes(1));
    expect(t.appendLog).toHaveBeenCalledTimes(1);
    expect(t.onComplete).toHaveBeenCalledWith("p", null);
  });

  it("stops after the current song when cancelled and does not report completion", async () => {
    const t = setup();
    await act(async () => {
      await t.result.current.begin("p", ["s", "s2"], null);
      t.result.current.cancel();
    });
    await settled(() => expect(t.result.current.job).toBeNull());
    expect(t.calls.filter((c) => c.startsWith("save"))).toHaveLength(1);
    expect(t.onComplete).not.toHaveBeenCalled();
  });

  it("drops a cancelled run that is waiting for the flow", async () => {
    const t = setup();
    await act(async () => {
      await t.result.current.begin("p", ["a"], null);
      t.result.current.cancel();
    });
    await settled(() => expect(t.result.current.job).toBeNull());
    expect(t.onComplete).not.toHaveBeenCalled();
  });

  it("abandons the run when the flow goes away without finishing", async () => {
    const t = setup();
    await act(async () => t.result.current.begin("p", ["a"], null));
    await settled(() => expect(t.result.current.awaitingFlow).toBe(true));
    t.loadFlow.active = false;
    act(() => t.result.current.abort());
    expect(t.result.current.job).toBeNull();
    expect(t.onComplete).not.toHaveBeenCalled();
    expect(t.loadFlow.dismiss).toHaveBeenCalled();
  });

  it("drops a run whose flow ended on its own", async () => {
    const t = setup();
    await act(async () => t.result.current.begin("p", ["a"], null));
    await settled(() => expect(t.result.current.awaitingFlow).toBe(true));
    t.loadFlow.active = false;
    await act(async () => t.result.current.refresh());
    await settled(() => expect(t.result.current.job).toBeNull());
    expect(t.onComplete).not.toHaveBeenCalled();
  });

  it("labels the flow's last button as starting the playlist when it will play afterwards, and clears it on finish", async () => {
    const t = setup();
    await act(async () => t.result.current.begin("p", ["a"], { songIds: ["a"], startSongId: null }));
    await settled(() => expect(t.result.current.awaitingFlow).toBe(true));
    expect(t.loadFlow.label).toHaveBeenLastCalledWith("Generate and play playlist");
    await act(async () => {
      t.result.current.handleFlowFinish(CHOSEN);
    });
    expect(t.loadFlow.label).toHaveBeenLastCalledWith(null);
  });

  it("labels the last button Generate saves when nothing plays afterwards", async () => {
    const t = setup();
    await act(async () => t.result.current.begin("p", ["a"], null));
    await settled(() => expect(t.result.current.awaitingFlow).toBe(true));
    expect(t.loadFlow.label).toHaveBeenLastCalledWith("Generate saves");
  });

  it("clears the label when the run is abandoned or the MIDI cannot be read", async () => {
    const t = setup();
    await act(async () => t.result.current.begin("p", ["a"], null));
    await settled(() => expect(t.result.current.awaitingFlow).toBe(true));
    act(() => t.result.current.abort());
    expect(t.loadFlow.label).toHaveBeenLastCalledWith(null);
    const bad = setup();
    await act(async () => bad.result.current.begin("p", ["bad"], null));
    await settled(() => expect(bad.loadFlow.dismiss).toHaveBeenCalled());
    expect(bad.loadFlow.label).toHaveBeenLastCalledWith(null);
  });

  it("does not take a flow finish when nothing is waiting for one", () => {
    const t = setup();
    expect(t.result.current.handleFlowFinish(CHOSEN)).toBe(false);
  });

  it("names the song being generated", async () => {
    const t = setup();
    await act(async () => t.result.current.begin("p", ["a", "b"], null));
    await settled(() => expect(t.result.current.progress).toBe("Generating saves 1 of 2: Alpha"));
  });

  it("never runs two engine operations at once", async () => {
    const t = setup();
    await act(async () => t.result.current.begin("p", ["s", "a", "b"], null));
    await settled(() => expect(t.result.current.awaitingFlow).toBe(true));
    await act(async () => {
      t.result.current.handleFlowFinish(CHOSEN);
    });
    await settled(() => expect(t.onComplete).toHaveBeenCalledTimes(1));
    expect(t.overlap()).toBe(1);
  });
});
