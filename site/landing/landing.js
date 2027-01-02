import { setupPiano } from "./demos/piano.js";

document.querySelectorAll("[data-replay]").forEach((button) => {
  button.addEventListener("click", () => {
    const box = button.closest(".demo");
    box.getAnimations({ subtree: true }).forEach((animation) => {
      animation.cancel();
      animation.play();
    });
    const pause = box.querySelector(".pause input");
    if (pause) pause.checked = false;
  });
});

setupPiano();
