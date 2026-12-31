import { test } from "node:test";
import assert from "node:assert/strict";
import { parseArgs, baseUrlFor } from "../src/config.js";

test("parseArgs reads --out and --repo, with defaults", () => {
  assert.deepEqual(parseArgs(["--out", "o", "--repo", "a/b"]), { out: "o", repo: "a/b" });
  assert.deepEqual(parseArgs([]), { out: "dist", repo: "smyGitt/HuMidi-Roblox-Piano-Autoplayer" });
});

test("parseArgs rejects an option with no value", () => {
  assert.throws(() => parseArgs(["--out"]), /needs a value/);
});

test("baseUrlFor gives the project pages address with a lowercase owner", () => {
  assert.equal(baseUrlFor("smyGitt/HuMidi-Roblox-Piano-Autoplayer"), "https://smygitt.github.io/HuMidi-Roblox-Piano-Autoplayer/");
});
