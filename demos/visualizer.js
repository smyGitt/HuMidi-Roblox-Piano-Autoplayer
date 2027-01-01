import { make, toggle } from "./common.js";
import { createPlayer } from "./player.js";

export const visualizer = (root) => {
  const player = createPlayer(root);
  const controls = make("div", "controls", undefined, root);
  toggle(controls, "Pedal strip", true, (on) => {
    player.state.pedal = on;
    player.update();
  });
  toggle(controls, "Left hand", true, (on) => {
    player.state.muted.L = !on;
    player.update();
  });
  toggle(controls, "Right hand", true, (on) => {
    player.state.muted.R = !on;
    player.update();
  });
  make("p", "muted", "Drag the notes, or the bar, to seek. The strip on the left edge is the pedal.", root);
};
