import { reduced, tone } from "./common.js";

const PERCENT = 100;

export const setupPiano = () => {
  const piano = document.querySelector(".piano");
  const roll = document.querySelector(".roll");

  const drop = (pad) => {
    if (reduced.matches) return;
    const note = document.createElement("span");
    note.className = "fall";
    note.style.left = `${(pad.offsetLeft / piano.offsetWidth) * PERCENT}%`;
    note.style.width = `${(pad.offsetWidth / piano.offsetWidth) * PERCENT}%`;
    note.addEventListener("animationend", () => note.remove());
    roll.appendChild(note);
  };

  const press = (pad) => {
    pad.classList.add("down");
    drop(pad);
    tone(Number(pad.dataset.freq));
  };

  piano.addEventListener("pointerdown", (event) => {
    const pad = event.target.closest(".pad");
    if (pad) press(pad);
  });

  piano.addEventListener("keydown", (event) => {
    const pad = event.target.closest(".pad");
    if (pad && (event.key === "Enter" || event.key === " ") && !event.repeat) {
      event.preventDefault();
      press(pad);
    }
  });

  const release = () => piano.querySelectorAll(".down").forEach((pad) => pad.classList.remove("down"));
  window.addEventListener("pointerup", release);
  piano.addEventListener("keyup", release);
};
