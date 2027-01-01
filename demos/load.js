import { make, toggle } from "./common.js";
import { createPlayer } from "./player.js";
import { NOTES } from "./song.js";

const MIDI_EXTENSION = /\.midi?$/i;
const SAMPLE = "Demo piece.mid";
const LOAD_MS = 900;

export const load = (root) => {
  const zone = make("div", "dropzone", "Drop a .mid file here, or click to load a demo piece", root);
  zone.tabIndex = 0;
  const player = createPlayer(root, { loaded: false });
  player.state.playing = false;
  const parts = make("div", "controls", undefined, root);
  const note = make("p", "muted", "Nothing loaded yet. The demo piece stands in for your file.", root);

  const show = (name) => {
    parts.replaceChildren();
    const left = NOTES.filter((item) => item.hand === "L").length;
    const right = NOTES.length - left;
    toggle(parts, `Right hand, ${right} notes`, true, (on) => {
      player.state.muted.R = !on;
      player.update();
    });
    toggle(parts, `Left hand, ${left} notes`, true, (on) => {
      player.state.muted.L = !on;
      player.update();
    });
    toggle(parts, `Pedal, ${player.state.intervals.length} events`, true, (on) => {
      player.state.pedal = on;
      player.update();
    });
    note.textContent = `${name} loaded. Switch parts on and off to hear what each contributes.`;
  };

  const start = (name) => {
    if (!MIDI_EXTENSION.test(name)) {
      note.textContent = `${name} is not a MIDI file, so it was skipped.`;
      return;
    }
    note.textContent = `Reading ${name}...`;
    zone.classList.add("busy");
    window.setTimeout(() => {
      zone.classList.remove("busy");
      player.state.loaded = true;
      player.state.playing = true;
      player.state.time = 0;
      show(name);
      player.update();
    }, LOAD_MS);
  };

  zone.addEventListener("dragover", (event) => {
    event.preventDefault();
    zone.classList.add("over");
  });
  zone.addEventListener("dragleave", () => zone.classList.remove("over"));
  zone.addEventListener("drop", (event) => {
    event.preventDefault();
    zone.classList.remove("over");
    Array.from(event.dataTransfer.files).slice(0, 1).forEach((file) => start(file.name));
  });
  zone.addEventListener("click", () => start(SAMPLE));
  zone.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      start(SAMPLE);
    }
  });
};
