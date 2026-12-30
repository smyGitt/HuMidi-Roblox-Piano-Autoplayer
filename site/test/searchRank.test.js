import { test } from "node:test";
import assert from "node:assert/strict";
import { tokenize, rank, MAX_RESULTS } from "../assets/searchRank.js";

const INDEX = [
  { page: "Hotkeys", heading: "Hotkeys", url: "Hotkeys.html", text: "Play and stop while Roblox is in front" },
  { page: "Saves", heading: "Loading a save", url: "Saves.html#loading", text: "Pick a save and load it back" },
  { page: "Themes", heading: "Pictures", url: "Themes.html#pictures", text: "Add a hotkey picture to the bar" },
];

test("tokenize lowercases and splits on anything that is not a letter or digit", () => {
  assert.deepEqual(tokenize("  Hot-Keys, v2! "), ["hot", "keys", "v2"]);
  assert.deepEqual(tokenize("   "), []);
});

test("an empty query finds nothing", () => {
  assert.deepEqual(rank(INDEX, ""), []);
});

test("heading matches outrank text matches", () => {
  const results = rank(INDEX, "hotkeys");
  assert.equal(results[0].url, "Hotkeys.html");
});

test("every word must match somewhere in the entry", () => {
  const results = rank(INDEX, "load save");
  assert.deepEqual(results.map((entry) => entry.url), ["Saves.html#loading"]);
  assert.deepEqual(rank(INDEX, "load zebra"), []);
});

test("a word matches the start of a longer word", () => {
  assert.deepEqual(rank(INDEX, "pict").map((entry) => entry.url), ["Themes.html#pictures"]);
});

test("results are capped", () => {
  const many = Array.from({ length: MAX_RESULTS + 5 }, (_, i) => ({ page: "P", heading: `Same ${i}`, url: `P.html#${i}`, text: "" }));
  assert.equal(rank(many, "same").length, MAX_RESULTS);
});
