// Splits src/App.css into src/styles/*.css and leaves App.css as the list of
// imports. It works on whatever is in your App.css, keeps every byte and keeps
// the order, so the cascade (and your own edits) behave exactly as before.
//
// Run once from the project folder: node tools/split-css.mjs
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

const SOURCE = "src/App.css";
const OUT = "src/styles";

// [file, section comment that starts it]. Each file runs until the next one.
const PARTS = [
  ["base", null],
  ["sidebar", "Sidebar"],
  ["transport-bar", "Transport bar"],
  ["controls", "Card"],
  ["playback", "Tab page"],
  ["humanize", "Humanize tab"],
  ["visualizer", "Visualizer tab"],
  ["dialogs", "Settings tab"],
  ["other-tabs", "Translator tab"],
  ["theme-dialog", "Theme dialog"],
  ["player-tools", "Player bar tools"],
];

function fail(message) {
  console.error(message);
  process.exit(1);
}

if (existsSync(OUT)) fail(`${OUT} already exists, so the stylesheet is split already.`);
const css = readFileSync(SOURCE, "utf8");

const found = [];
for (const [name, section] of PARTS) {
  const at = section === null ? 0 : css.indexOf(`/* --- ${section}`);
  if (at === -1) console.warn(`No "${section}" section; it stays with the file before it.`);
  else found.push({ name, at });
}
found.sort((a, b) => a.at - b.at);

const chunks = found.map(({ name, at }, i) => ({ name, text: css.slice(at, found[i + 1]?.at ?? css.length) }));
for (const { name, text } of chunks) {
  const bare = text.replace(/\/\*[\s\S]*?\*\//g, "");
  if (bare.split("{").length !== bare.split("}").length) fail(`${name} would cut a rule in half; nothing was written.`);
}
if (chunks.map((c) => c.text).join("") !== css) fail("The parts do not add up to the original; nothing was written.");

mkdirSync(OUT);
for (const { name, text } of chunks) writeFileSync(`${OUT}/${name}.css`, text);
writeFileSync(
  SOURCE,
  "/* The order matters: a later file wins over an earlier one. */\n" +
    chunks.map((c) => `@import "./styles/${c.name}.css";\n`).join(""),
);
console.log(`Split ${SOURCE} into ${chunks.length} files in ${OUT}.`);
