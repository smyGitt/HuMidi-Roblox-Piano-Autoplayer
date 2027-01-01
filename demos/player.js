import { animate, fontSpec, make, reduced } from "./common.js";
import { drawKeys, keyRect, HIGH, LOW } from "./keys.js";
import { BAR, DURATION, NOTES, barStarts } from "./song.js";
import { confidence, defaultCurves, intervals } from "./pedalModel.js";

const LOOK_AHEAD = 3;
const PIANO_SHARE = 0.2;
const PEDAL_SHARE = 0.05;
const NOTE_GAP = 2;
const PROGRESS_WIDTH = 3;
const PEDAL_EDGE = 6;
const SCRUB_STEPS = 1000;
const MIN_NOTE_HEIGHT = 3;
const CLOCK_PAD = 2;
const CLOCK_MINUTE = 60;
const BLACK_INSET = 2;

export const vizColors = (element) => {
  const style = getComputedStyle(element);
  const read = (name) => style.getPropertyValue(name).trim();
  return {
    bg: read("--v-bg"),
    left: read("--v-left"),
    right: read("--v-right"),
    progress: read("--v-progress"),
    measure: read("--v-measure"),
    keyWhite: read("--v-white"),
    keyBlack: read("--v-black"),
    pressed: read("--v-pressed"),
    pedal: read("--v-pedal"),
    text: read("--v-text"),
    on: read("--v-on"),
    off: read("--v-off"),
  };
};

export const clock = (seconds) => {
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / CLOCK_MINUTE)}:${String(whole % CLOCK_MINUTE).padStart(CLOCK_PAD, "0")}`;
};

export const createPlayer = (root, options = {}) => {
  const wrap = make("div", "viz", undefined, root);
  wrap.dataset.theme = options.theme || "teto";
  const canvas = make("canvas", "viz-canvas", undefined, wrap);
  const bar = make("div", "transport", undefined, wrap);
  const playButton = make("button", "chip", "Pause", bar);
  playButton.type = "button";
  const scrub = make("input", "scrub", undefined, bar);
  scrub.type = "range";
  scrub.min = 0;
  scrub.max = SCRUB_STEPS;
  scrub.value = 0;
  scrub.setAttribute("aria-label", "Seek");
  const stamp = make("output", "stamp", "0:00", bar);

  const state = {
    time: 0,
    playing: !reduced.matches,
    tempo: 1,
    shift: 0,
    muted: { L: false, R: false },
    pedal: true,
    loaded: options.loaded !== false,
    intervals: intervals(confidence(), defaultCurves()),
  };
  let last = 0;
  let drag = null;

  const setTime = (seconds) => {
    state.time = ((seconds % DURATION) + DURATION) % DURATION;
  };

  const sync = () => {
    if (document.activeElement !== scrub) scrub.value = Math.round((state.time / DURATION) * SCRUB_STEPS);
    stamp.textContent = `${clock(state.time)} / ${clock(DURATION)}`;
    playButton.textContent = state.playing ? "Pause" : "Play";
  };

  const redraw = animate(canvas, (ctx, width, height, seconds) => {
    const colors = vizColors(wrap);
    const delta = seconds - last;
    last = seconds;
    if (state.playing && state.loaded && delta > 0 && delta < 1) setTime(state.time + delta * state.tempo);
    const pianoHeight = height * PIANO_SHARE;
    const pedalHeight = state.pedal ? height * PEDAL_SHARE : 0;
    const hitY = height - pianoHeight - pedalHeight;
    const perSecond = hitY / LOOK_AHEAD;
    ctx.fillStyle = colors.bg;
    ctx.fillRect(0, 0, width, height);
    const pressed = new Set();
    if (state.loaded) {
      ctx.fillStyle = colors.measure;
      barStarts().forEach((start) => {
        const y = hitY - (start - state.time) * perSecond;
        if (y >= 0 && y <= hitY) ctx.fillRect(0, y, width, 1);
      });
      if (state.pedal) {
        ctx.fillStyle = colors.pedal;
        ctx.globalAlpha = 0.5;
        state.intervals.forEach(([from, to]) => {
          const top = Math.max(hitY - (to - state.time) * perSecond, 0);
          const bottom = Math.min(hitY - (from - state.time) * perSecond, hitY);
          if (bottom > top) ctx.fillRect(0, top, PEDAL_EDGE, bottom - top);
        });
        ctx.globalAlpha = 1;
      }
      NOTES.forEach((note) => {
        if (state.muted[note.hand]) return;
        const pitch = note.pitch + state.shift;
        if (pitch < LOW || pitch > HIGH) return;
        const bottom = hitY - (note.start - state.time) * perSecond;
        const top = bottom - note.dur * perSecond;
        const active = state.time >= note.start && state.time < note.start + note.dur;
        if (active) pressed.add(pitch);
        if (bottom < 0 || top > hitY) return;
        const rect = keyRect(pitch, width);
        ctx.fillStyle = active ? colors.pressed : note.hand === "L" ? colors.left : colors.right;
        ctx.fillRect(rect.x + NOTE_GAP / 2, Math.max(top, 0), rect.w - NOTE_GAP, Math.max(Math.min(bottom, hitY) - Math.max(top, 0), MIN_NOTE_HEIGHT));
      });
      ctx.fillStyle = colors.progress;
      ctx.fillRect(0, hitY - PROGRESS_WIDTH / 2, width, PROGRESS_WIDTH);
    }
    if (!state.loaded) {
      ctx.font = fontSpec();
      ctx.fillStyle = colors.text;
      ctx.textAlign = "center";
      ctx.fillText("No file loaded", width / 2, hitY / 2);
      ctx.textAlign = "start";
    }
    if (state.pedal) {
      const down = state.loaded && state.intervals.some(([from, to]) => state.time >= from && state.time < to);
      ctx.fillStyle = down ? colors.pedal : colors.measure;
      ctx.fillRect(BLACK_INSET, hitY + BLACK_INSET, width - BLACK_INSET * 2, pedalHeight - BLACK_INSET);
    }
    drawKeys(ctx, width, height - pianoHeight, pianoHeight, pressed, colors);
    sync();
  });

  const update = () => {
    sync();
    redraw();
  };

  playButton.addEventListener("click", () => {
    state.playing = !state.playing;
    update();
  });
  scrub.addEventListener("input", () => {
    setTime((Number(scrub.value) / SCRUB_STEPS) * DURATION);
    update();
  });
  scrub.addEventListener("change", () => scrub.blur());
  canvas.addEventListener("pointerdown", (event) => {
    drag = event.clientY;
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener("pointermove", (event) => {
    if (drag === null) return;
    const perSecond = (canvas.clientHeight * (1 - PIANO_SHARE - (state.pedal ? PEDAL_SHARE : 0))) / LOOK_AHEAD;
    setTime(state.time + (event.clientY - drag) / perSecond);
    drag = event.clientY;
    update();
  });
  const release = () => {
    drag = null;
  };
  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointercancel", release);
  if (reduced.matches) playButton.disabled = true;
  update();
  return { wrap, state, update, setTime, bar: BAR };
};
