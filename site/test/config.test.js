import { test } from "node:test";
import assert from "node:assert/strict";
import { siteFor, parseArgs, baseUrlFor } from "../src/config.js";

test("siteFor derives the repository and wiki urls", () => {
  assert.deepEqual(siteFor("smyGitt/HuMidi-Roblox-Piano-Autoplayer"), {
    name: "HuMidi",
    repoUrl: "https://github.com/smyGitt/HuMidi-Roblox-Piano-Autoplayer",
    wikiUrl: "https://github.com/smyGitt/HuMidi-Roblox-Piano-Autoplayer/wiki",
    homeUrl: "../index.html",
  });
});

test("parseArgs reads --wiki and --out, with defaults", () => {
  assert.deepEqual(parseArgs(["--wiki", "w", "--out", "o", "--repo", "a/b"]), { wiki: "w", out: "o", repo: "a/b" });
  assert.deepEqual(parseArgs([]), { wiki: "wiki", out: "dist", repo: "smyGitt/HuMidi-Roblox-Piano-Autoplayer" });
});

test("parseArgs rejects an option with no value", () => {
  assert.throws(() => parseArgs(["--wiki"]), /needs a value/);
});

test("baseUrlFor gives the project pages address with a lowercase owner", () => {
  assert.equal(baseUrlFor("smyGitt/HuMidi-Roblox-Piano-Autoplayer"), "https://smygitt.github.io/HuMidi-Roblox-Piano-Autoplayer/");
});

test("siteFor links the brand back to the landing page one level up", () => {
  assert.equal(siteFor("a/b").homeUrl, "../index.html");
});
