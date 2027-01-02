import { describe, expect, it } from "vitest";
import { sortSaves } from "./sortSaves";

const save = (saveName: string) => ({ saveName, filepath: `/saves/${saveName}.json` });

describe("sortSaves", () => {
  it("puts pinned saves first and sorts each group by name", () => {
    const saves = [save("delta"), save("alpha"), save("charlie"), save("bravo")];
    const pinned = new Set(["/saves/delta.json", "/saves/bravo.json"]);
    const result = sortSaves(saves, (p) => pinned.has(p));
    expect(result.pinned.map((s) => s.saveName)).toEqual(["bravo", "delta"]);
    expect(result.unpinned.map((s) => s.saveName)).toEqual(["alpha", "charlie"]);
  });

  it("ignores case and orders numbers naturally", () => {
    const result = sortSaves([save("take 10"), save("Take 2"), save("alpha")], () => false);
    expect(result.unpinned.map((s) => s.saveName)).toEqual(["alpha", "Take 2", "take 10"]);
  });

  it("sorts Korean names alongside Latin ones without throwing", () => {
    const result = sortSaves([save("다"), save("가"), save("나"), save("Zed")], () => false);
    expect(result.unpinned.map((s) => s.saveName).filter((n) => n !== "Zed")).toEqual(["가", "나", "다"]);
    expect(result.unpinned).toHaveLength(4);
  });
});
