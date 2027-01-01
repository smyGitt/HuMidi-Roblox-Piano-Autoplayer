import { describe, expect, it, vi } from "vitest";
import { readSaves } from "./saveSource";

const row = { path: "p", filename: "f.json", song_id: "a", song_name: "A", created: "x" };

describe("readSaves", () => {
  it("lists the saves of the save folder", async () => {
    const listSaves = vi.fn(() => Promise.resolve([row]));
    expect(await readSaves({ getSaveDir: () => Promise.resolve("dir"), listSaves })).toEqual([row]);
    expect(listSaves).toHaveBeenCalledWith("dir");
  });

  it("is empty when there is no save folder", async () => {
    const listSaves = vi.fn();
    expect(await readSaves({ getSaveDir: () => Promise.resolve(""), listSaves })).toEqual([]);
    expect(listSaves).not.toHaveBeenCalled();
  });

  it("is empty when either call fails", async () => {
    expect(await readSaves({ getSaveDir: () => Promise.reject(new Error("x")), listSaves: vi.fn() })).toEqual([]);
    expect(await readSaves({ getSaveDir: () => Promise.resolve("d"), listSaves: () => Promise.reject(new Error("x")) })).toEqual([]);
  });
});
