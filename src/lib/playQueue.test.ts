import { describe, expect, it } from "vitest";
import { changeList, enqueue, removeEntry, replaceFile, reshuffle, startQueue, type PlayQueue } from "./playQueue";

const files = (queue: PlayQueue) => queue.entries.map((e) => (e.queued ? `+${e.file}` : e.file));
const list = ["a", "b", "c"];

describe("enqueue", () => {
  it("plays queued songs right after the current one, first in first out, and keeps them", () => {
    let queue = enqueue(enqueue(startQueue(list, false, 0), "x"), "y");
    expect(files(queue)).toEqual(["a", "+x", "+y", "b", "c"]);
    queue = { ...queue, position: 3 };
    expect(files(queue)).toEqual(["a", "+x", "+y", "b", "c"]);
  });

  it("drops them when another song is picked", () => {
    const queue = enqueue(startQueue(list, false, 0), "x");
    expect(files(startQueue(list, false, 2, queue))).toEqual(list);
  });

  it("keeps songs queued before anything played", () => {
    expect(files(startQueue(list, false, 1, enqueue(null, "x")))).toEqual(["a", "b", "+x", "c"]);
  });

  it("follows a file loaded on its own", () => {
    expect(files(enqueue(null, "x", "solo"))).toEqual(["solo", "+x"]);
  });
});

describe("editing a running queue", () => {
  const queue = { ...enqueue(startQueue(list, false, 1), "x"), position: 2 };

  it("keeps the queued song behind the one it followed", () => {
    const next = changeList(queue, ["c", "b", "a"], false);
    expect(files(next)).toEqual(["c", "b", "+x", "a"]);
    expect(next.position).toBe(2);
  });

  it("removes and repoints", () => {
    expect(removeEntry(queue, 0).position).toBe(1);
    expect(files(replaceFile(queue, "x", null))).toEqual(["a", "b", "+x", "c"]);
    expect(files(replaceFile(queue, "a", null))).toEqual(["b", "+x", "c"]);
    expect(files(replaceFile(queue, "a", "z"))).toEqual(["z", "b", "+x", "c"]);
  });

  it("shuffles from the song the queued one followed", () => {
    expect(files(reshuffle(queue, true)).slice(0, 2)).toEqual(["b", "+x"]);
  });
});
