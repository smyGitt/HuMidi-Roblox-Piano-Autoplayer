import { make, slider } from "./common.js";
import { createPlayer } from "./player.js";
import { BPM } from "./song.js";

const PERCENT = 100;
const TEMPO_MIN = 10;
const TEMPO_MAX = 200;
const SHIFT_LIMIT = 12;

export const playback = (root) => {
  const player = createPlayer(root);
  const controls = make("div", "controls", undefined, root);
  const readout = make("p", "muted", "", root);
  const show = () => {
    const bpm = Math.round(BPM * player.state.tempo);
    const sign = player.state.shift > 0 ? "+" : "";
    readout.textContent = `Playing at ${bpm} BPM, transposed ${sign}${player.state.shift} semitones. Notes that leave the keyboard are dropped, as in the app.`;
    player.update();
  };
  slider(controls, "Tempo", TEMPO_MIN, TEMPO_MAX, PERCENT, (value) => {
    player.state.tempo = value / PERCENT;
    show();
  }, (value) => `${value}%`);
  slider(controls, "Transpose", -SHIFT_LIMIT, SHIFT_LIMIT, 0, (value) => {
    player.state.shift = value;
    show();
  }, (value) => (value > 0 ? `+${value}` : `${value}`));
};
