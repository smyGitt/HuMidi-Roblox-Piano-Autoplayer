import { make } from "./common.js";
import { createPlayer } from "./player.js";

const THEMES = [
  ["midnight", "Midnight"],
  ["light", "Light"],
  ["miku", "Hatsune Miku"],
  ["teto", "Kasane Teto"],
];

export const themes = (root) => {
  const picker = make("div", "controls", undefined, root);
  const player = createPlayer(root);
  const buttons = THEMES.map(([id, label]) => {
    const button = make("button", `swatch swatch-${id}`, label, picker);
    button.type = "button";
    button.addEventListener("click", () => {
      player.wrap.dataset.theme = id;
      buttons.forEach((other) => other.setAttribute("aria-pressed", String(other === button)));
      player.update();
    });
    return button;
  });
  buttons[THEMES.length - 1].setAttribute("aria-pressed", "true");
  make("p", "muted", "Notes, keys, the progress line and the pedal all follow the theme, the same palettes the app ships with.", root);
};
