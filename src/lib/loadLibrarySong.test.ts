import { describe, expect, it, vi } from "vitest";
import { loadLibrarySong, type LoadLibrarySongDeps } from "./loadLibrarySong";
import type { SongFolder } from "./tauri";

const midi: SongFolder = { song_id: "m", name: "Moon", midi_path: "C:\\songs\\moon.mid", source: "midi" };
const sheet: SongFolder = { song_id: "t", name: "Sheet", midi_path: null, source: "text_sheet" };
const empty: SongFolder = { song_id: "e", name: "Empty", midi_path: null, source: "midi" };

function deps(folders: SongFolder[]): LoadLibrarySongDeps {
  return {
    listSongFolders: vi.fn(() => Promise.resolve(folders)),
    getSongSheet: vi.fn(() => Promise.resolve({ text: "abc", bpm: 90 })),
    expectLoadFlow: vi.fn(),
    loadFile: vi.fn(() => Promise.resolve()),
    loadTranslatedSheet: vi.fn(() => Promise.resolve()),
  };
}

describe("loadLibrarySong", () => {
  it("loads a MIDI song's file under its file name, expecting the parts flow first", async () => {
    const d = deps([midi]);
    expect(await loadLibrarySong("m", d)).toEqual({ midiPath: "C:\\songs\\moon.mid" });
    expect(d.loadFile).toHaveBeenCalledWith("C:\\songs\\moon.mid", "moon.mid");
    expect(vi.mocked(d.expectLoadFlow).mock.invocationCallOrder[0]).toBeLessThan(
      vi.mocked(d.loadFile).mock.invocationCallOrder[0],
    );
  });

  it("loads a text sheet song from its stored sheet without expecting the parts flow, which a sheet never has", async () => {
    const d = deps([sheet]);
    expect(await loadLibrarySong("t", d)).toEqual({ midiPath: null });
    expect(d.getSongSheet).toHaveBeenCalledWith("t");
    expect(d.loadTranslatedSheet).toHaveBeenCalledWith("abc", 90, "t");
    expect(d.expectLoadFlow).not.toHaveBeenCalled();
  });

  it("does nothing for an unknown song", async () => {
    const d = deps([midi]);
    expect(await loadLibrarySong("zz", d)).toBeNull();
    expect(d.expectLoadFlow).not.toHaveBeenCalled();
    expect(d.loadFile).not.toHaveBeenCalled();
  });

  it("does nothing for a folder with no MIDI", async () => {
    const d = deps([empty]);
    expect(await loadLibrarySong("e", d)).toBeNull();
    expect(d.expectLoadFlow).not.toHaveBeenCalled();
    expect(d.loadFile).not.toHaveBeenCalled();
  });

  it("does not expect the parts flow when the sheet cannot be read", async () => {
    const d = deps([sheet]);
    vi.mocked(d.getSongSheet).mockRejectedValue(new Error("gone"));
    await expect(loadLibrarySong("t", d)).rejects.toThrow("gone");
    expect(d.expectLoadFlow).not.toHaveBeenCalled();
  });
});
