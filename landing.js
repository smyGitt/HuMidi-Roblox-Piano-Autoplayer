import { humanize } from "./demos/humanize.js";
import { load } from "./demos/load.js";
import { make } from "./demos/common.js";
import { pedal } from "./demos/pedal.js";
import { playback } from "./demos/playback.js";
import { setupPiano } from "./demos/piano.js";
import { themes } from "./demos/themes.js";
import { translator } from "./demos/translator.js";
import { visualizer } from "./demos/visualizer.js";

const DEMOS = { load, playback, humanize, pedal, visualizer, translator, themes };

document.querySelectorAll("[data-demo]").forEach((root) => {
  const build = DEMOS[root.dataset.demo];
  make("p", "demo-label", root.dataset.label, root);
  build(root);
});

setupPiano();
