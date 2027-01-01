import { animate, chip, fontSpec, make, reduced, slider } from "./common.js";
import { HIGH, LOW } from "./keys.js";
import { seeded } from "./random.js";
import { clock, vizColors } from "./player.js";
import { BAR, BEAT, NOTES } from "./song.js";

const WINDOW_BARS = 2;
const WINDOW = BAR * WINDOW_BARS;
const PERCENT = 100;
const PAD = 8;
const CHORD_EPS = 0.001;
const RANDOM_FIELDS = 8;
const SEED = 11;
const TWO_PI = Math.PI * 2;
const TIMING_SPREAD = 0.08;
const SWAY_SPREAD = 0.06;
const DRIFT_SPREAD = 0.07;
const HANDS_SPREAD = 0.05;
const CHORD_SPREAD = 0.045;
const ARTICULATION_CUT = 0.5;
const MISTAKE_CHANCE = 0.5;
const CONNECTOR = 1;
const TWEEN_RATE = 5;
const LABEL_BASELINE = 14;
const MS = 1000;
const FIELDS = [
  ["timing", "Vary timing"],
  ["articulation", "Vary articulation"],
  ["sway", "Tempo sway"],
  ["hands", "Simulate hands"],
  ["chord", "Chord roll"],
  ["drift", "Hand drift"],
  ["mistakes", "Mistake chance"],
];
const PRESETS = {
  Off: { timing: 0, articulation: 0, sway: 0, hands: 0, chord: 0, drift: 0, mistakes: 0 },
  Noob: { timing: 0.8, articulation: 0.7, sway: 0.7, hands: 0.6, chord: 0.6, drift: 0.8, mistakes: 0.6 },
  Average: { timing: 0.5, articulation: 0.45, sway: 0.45, hands: 0.4, chord: 0.4, drift: 0.5, mistakes: 0.3 },
  Pro: { timing: 0.2, articulation: 0.2, sway: 0.2, hands: 0.2, chord: 0.2, drift: 0.2, mistakes: 0.08 },
};

const windowNotes = NOTES.filter((note) => note.start < WINDOW);
const rolls = seeded(windowNotes.length * RANDOM_FIELDS, SEED);
const chordIndex = windowNotes.map((note, index) =>
  windowNotes.slice(0, index).filter((other) => other.hand === note.hand && Math.abs(other.start - note.start) < CHORD_EPS).length,
);

export const humanize = (root) => {
  const wrap = make("div", "viz viz-flat", undefined, root);
  wrap.dataset.theme = "teto";
  const canvas = make("canvas", "viz-canvas viz-humanize", undefined, wrap);
  const bar = make("div", "transport", undefined, wrap);
  const playButton = make("button", "chip", "Pause", bar);
  playButton.type = "button";
  const stamp = make("output", "stamp", "", bar);
  const presets = make("div", "controls", undefined, root);
  const sliders = make("div", "controls slider-grid", undefined, root);
  const info = make("p", "muted", "", root);

  const current = { ...PRESETS.Off };
  const target = { ...PRESETS.Average };
  const inputs = {};
  const state = { time: 0, playing: !reduced.matches, drag: false };
  let last = 0;

  const roll = (index, field) => rolls[index * RANDOM_FIELDS + field];
  const placed = (note, index, params) => {
    const start = note.start;
    let shift = (roll(index, 0) * 2 - 1) * params.timing * TIMING_SPREAD;
    shift += Math.sin((TWO_PI * start) / WINDOW) * params.sway * SWAY_SPREAD;
    shift += Math.sin(start * 0.9 + (note.hand === "L" ? 0 : 2)) * params.drift * DRIFT_SPREAD;
    shift += (note.hand === "R" ? 1 : -1) * params.hands * HANDS_SPREAD;
    shift += chordIndex[index] * params.chord * CHORD_SPREAD;
    const wrong = roll(index, 2) < params.mistakes * MISTAKE_CHANCE;
    const pitch = note.pitch + (wrong ? (roll(index, 3) < 0.5 ? -1 : 1) : 0);
    return { start: start + shift, dur: note.dur * (1 - roll(index, 1) * params.articulation * ARTICULATION_CUT), pitch, wrong };
  };

  const redraw = animate(canvas, (ctx, width, height, seconds) => {
    const colors = vizColors(wrap);
    const delta = seconds - last;
    last = seconds;
    if (state.playing && delta > 0 && delta < 1) state.time = (state.time + delta) % WINDOW;
    FIELDS.forEach(([key]) => {
      const gap = target[key] - current[key];
      current[key] = reduced.matches || Math.abs(gap) < 0.003 ? target[key] : current[key] + gap * Math.min(delta * TWEEN_RATE, 1);
    });
    const rows = HIGH - LOW + 1;
    const rowH = (height - PAD * 2) / rows;
    const x = (time) => PAD + (time / WINDOW) * (width - PAD * 2);
    const y = (pitch) => height - PAD - (pitch - LOW + 1) * rowH;
    ctx.fillStyle = colors.bg;
    ctx.fillRect(0, 0, width, height);
    for (let beat = 0; beat <= WINDOW_BARS * 4; beat += 1) {
      ctx.fillStyle = beat % 4 === 0 ? colors.pedal : colors.measure;
      ctx.fillRect(x(beat * BEAT), 0, 1, height);
    }
    let total = 0;
    let wrongCount = 0;
    windowNotes.forEach((note, index) => {
      const human = placed(note, index, current);
      total += Math.abs(human.start - note.start);
      if (human.wrong) wrongCount += 1;
      const top = y(human.pitch);
      ctx.strokeStyle = colors.keyWhite;
      ctx.globalAlpha = 0.35;
      ctx.strokeRect(x(note.start), y(note.pitch), x(note.start + note.dur) - x(note.start), Math.max(rowH, 2));
      ctx.globalAlpha = 1;
      ctx.fillStyle = colors.progress;
      ctx.fillRect(x(note.start), y(note.pitch) + rowH / 2, x(human.start) - x(note.start), CONNECTOR);
      const active = state.time >= human.start && state.time < human.start + human.dur;
      ctx.fillStyle = active ? colors.pressed : note.hand === "L" ? colors.left : colors.right;
      ctx.fillRect(x(human.start), top, Math.max(x(human.start + human.dur) - x(human.start), 2), Math.max(rowH, 2));
      if (human.wrong) {
        ctx.strokeStyle = colors.progress;
        ctx.lineWidth = 2;
        ctx.strokeRect(x(human.start) - 1, top - 1, Math.max(x(human.start + human.dur) - x(human.start), 2) + 2, Math.max(rowH, 2) + 2);
        ctx.lineWidth = 1;
      }
    });
    ctx.fillStyle = colors.progress;
    ctx.fillRect(x(state.time) - 1, 0, 2, height);
    ctx.font = fontSpec();
    ctx.fillStyle = colors.text;
    ctx.fillText("Outlines: the score, exactly on the grid. Bars: what gets played.", PAD, LABEL_BASELINE);
    stamp.textContent = `${clock(state.time)} / ${clock(WINDOW)}`;
    playButton.textContent = state.playing ? "Pause" : "Play";
    info.textContent = `Average timing shift ${Math.round((total / windowNotes.length) * MS)} ms, ${wrongCount} wrong note${wrongCount === 1 ? "" : "s"} in these two bars.`;
  });

  const seek = (event) => {
    const rect = canvas.getBoundingClientRect();
    state.time = Math.min(Math.max(((event.clientX - rect.left - PAD) / (rect.width - PAD * 2)) * WINDOW, 0), WINDOW);
    redraw();
  };
  canvas.addEventListener("pointerdown", (event) => {
    state.drag = true;
    canvas.setPointerCapture(event.pointerId);
    seek(event);
  });
  canvas.addEventListener("pointermove", (event) => {
    if (state.drag) seek(event);
  });
  const release = () => {
    state.drag = false;
  };
  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointercancel", release);
  playButton.addEventListener("click", () => {
    state.playing = !state.playing;
    redraw();
  });
  if (reduced.matches) playButton.disabled = true;

  let applying = false;
  const apply = (values) => {
    applying = true;
    FIELDS.forEach(([key]) => {
      target[key] = values[key];
      inputs[key].input.value = Math.round(values[key] * PERCENT);
      inputs[key].input.dispatchEvent(new Event("input"));
    });
    applying = false;
    redraw();
  };
  const buttons = Object.keys(PRESETS).map((name) =>
    chip(presets, name, () => {
      buttons.forEach((button) => button.setAttribute("aria-pressed", String(button.textContent === name)));
      apply(PRESETS[name]);
    }),
  );
  FIELDS.forEach(([key, label]) => {
    inputs[key] = slider(sliders, label, 0, PERCENT, Math.round(target[key] * PERCENT), (value) => {
      if (applying) return;
      target[key] = value / PERCENT;
      buttons.forEach((button) => button.setAttribute("aria-pressed", "false"));
      redraw();
    }, (value) => `${value}%`);
  });
  buttons[2].setAttribute("aria-pressed", "true");
};
