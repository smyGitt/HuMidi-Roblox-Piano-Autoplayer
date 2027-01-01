import { animate, chip, fontSpec, make, reduced } from "./common.js";
import { addNode, confidence, defaultCurves, FPS, intervals, moveNode, removeNode, valueAt } from "./pedalModel.js";
import { clock, vizColors } from "./player.js";
import { DURATION, NOTES } from "./song.js";
import { HIGH, LOW } from "./keys.js";

const CHART_SHARE = 0.5;
const ROLL_SHARE = 0.34;
const GAP = 10;
const NODE = 9;
const HIT = 14;
const PAD = 8;
const LABEL_BASELINE = 14;
const LINE_WIDTH = 2;
const SWEEP_FULL = 2.4;
const SWEEP_EDIT = 0.9;
const SHADE = 0.3;
const SCRUB_STEPS = 1000;

export const pedal = (root) => {
  const wrap = make("div", "viz viz-flat", undefined, root);
  wrap.dataset.theme = "teto";
  const canvas = make("canvas", "viz-canvas viz-chart", undefined, wrap);
  const bar = make("div", "transport", undefined, wrap);
  const playButton = make("button", "chip", "Pause", bar);
  playButton.type = "button";
  const scrub = make("input", "scrub", undefined, bar);
  scrub.type = "range";
  scrub.min = 0;
  scrub.max = SCRUB_STEPS;
  scrub.value = 0;
  scrub.setAttribute("aria-label", "Seek");
  const stamp = make("output", "stamp", "", bar);
  const controls = make("div", "controls", undefined, root);
  const info = make("p", "muted", "", root);
  make("p", "muted", "Drag a square to move a threshold. Double-click a line to add a node, right-click a node to remove it. Drag anywhere else to seek.", root);

  const values = confidence();
  const curves = defaultCurves();
  const state = { time: 0, playing: !reduced.matches, drag: null, seek: false, sweepFor: SWEEP_FULL, sweepAt: null, want: true };
  let last = 0;
  let current = intervals(values, curves);

  const layout = (width, height) => {
    const chartH = height * CHART_SHARE;
    const rollTop = chartH + GAP;
    const rollH = height * ROLL_SHARE;
    const stripTop = rollTop + rollH + GAP / 2;
    return { chartH, rollTop, rollH, stripTop, stripH: height - stripTop, plotW: width - PAD * 2 };
  };
  const timeX = (time, width) => PAD + (time / DURATION) * (width - PAD * 2);
  const xTime = (x, width) => Math.min(Math.max(((x - PAD) / (width - PAD * 2)) * DURATION, 0), DURATION);
  const valueY = (value, chartH) => chartH - PAD - value * (chartH - PAD * 2);
  const yValue = (y, chartH) => (chartH - PAD - y) / (chartH - PAD * 2);

  const sweep = (duration) => {
    state.sweepFor = duration;
    state.want = true;
  };

  const redraw = animate(canvas, (ctx, width, height, seconds) => {
    const colors = vizColors(wrap);
    const delta = seconds - last;
    last = seconds;
    if (state.playing && delta > 0 && delta < 1) state.time = (state.time + delta) % DURATION;
    if (state.want) {
      state.sweepAt = seconds;
      state.want = false;
    }
    const progress = reduced.matches || state.sweepAt === null ? 1 : Math.min((seconds - state.sweepAt) / state.sweepFor, 1);
    const reach = progress * DURATION;
    const { chartH, rollTop, rollH, stripTop, stripH } = layout(width, height);
    ctx.fillStyle = colors.bg;
    ctx.fillRect(0, 0, width, height);

    const shown = current.filter(([from]) => from <= reach).map(([from, to]) => [from, Math.min(to, reach)]);
    ctx.globalAlpha = SHADE;
    ctx.fillStyle = colors.pedal;
    shown.forEach(([from, to]) => ctx.fillRect(timeX(from, width), 0, timeX(to, width) - timeX(from, width), chartH));
    ctx.globalAlpha = 1;

    ctx.strokeStyle = colors.measure;
    ctx.lineWidth = 1;
    [0.25, 0.5, 0.75].forEach((level) => {
      ctx.beginPath();
      ctx.moveTo(PAD, valueY(level, chartH));
      ctx.lineTo(width - PAD, valueY(level, chartH));
      ctx.stroke();
    });

    ctx.strokeStyle = colors.right;
    ctx.lineWidth = LINE_WIDTH;
    ctx.beginPath();
    values.forEach((value, frame) => {
      const x = timeX(frame / FPS, width);
      const y = valueY(value, chartH);
      if (frame === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();

    [["on", colors.on], ["off", colors.off]].forEach(([kind, color]) => {
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(PAD, valueY(valueAt(curves[kind], 0), chartH));
      curves[kind].forEach((node) => ctx.lineTo(timeX(node.time, width), valueY(node.value, chartH)));
      ctx.lineTo(width - PAD, valueY(valueAt(curves[kind], DURATION), chartH));
      ctx.stroke();
      curves[kind].forEach((node) => {
        ctx.fillRect(timeX(node.time, width) - NODE / 2, valueY(node.value, chartH) - NODE / 2, NODE, NODE);
      });
    });

    ctx.font = fontSpec();
    ctx.fillStyle = colors.text;
    ctx.fillText("Pedal confidence", PAD, LABEL_BASELINE);
    ctx.fillStyle = colors.on;
    ctx.fillText("On", PAD + 130, LABEL_BASELINE);
    ctx.fillStyle = colors.off;
    ctx.fillText("Off", PAD + 160, LABEL_BASELINE);

    const rowH = rollH / (HIGH - LOW + 1);
    NOTES.forEach((note) => {
      const x = timeX(note.start, width);
      const w = Math.max(timeX(note.start + note.dur, width) - x - 1, 1);
      const active = state.time >= note.start && state.time < note.start + note.dur;
      ctx.fillStyle = active ? colors.pressed : note.hand === "L" ? colors.left : colors.right;
      ctx.fillRect(x, rollTop + rollH - (note.pitch - LOW + 1) * rowH, w, Math.max(rowH, 2));
    });

    ctx.fillStyle = colors.measure;
    ctx.fillRect(PAD, stripTop, width - PAD * 2, stripH);
    ctx.fillStyle = colors.pedal;
    shown.forEach(([from, to]) => ctx.fillRect(timeX(from, width), stripTop, timeX(to, width) - timeX(from, width), stripH));
    const down = shown.some(([from, to]) => state.time >= from && state.time < to);
    ctx.fillStyle = down ? colors.bg : colors.text;
    ctx.fillText(down ? "Pedal down" : "Pedal up", PAD * 2, stripTop + stripH / 2 + LABEL_BASELINE / 3);

    ctx.fillStyle = colors.progress;
    ctx.fillRect(timeX(state.time, width) - 1, 0, LINE_WIDTH, height);
    if (progress < 1) {
      ctx.fillStyle = colors.text;
      ctx.fillRect(timeX(reach, width) - 1, 0, LINE_WIDTH, chartH);
    }

    if (document.activeElement !== scrub) scrub.value = Math.round((state.time / DURATION) * SCRUB_STEPS);
    stamp.textContent = `${clock(state.time)} / ${clock(DURATION)}`;
    playButton.textContent = state.playing ? "Pause" : "Play";
    info.textContent = `${shown.length} pedal presses ${progress < 1 ? "generated so far" : "generated from these curves"}, ${Math.round((shown.reduce((sum, [a, b]) => sum + b - a, 0) / DURATION) * 100)}% of the song held.`;
  });

  const point = (event) => {
    const rect = canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top, w: rect.width, h: rect.height };
  };
  const hitNode = (p) => {
    const { chartH } = layout(p.w, p.h);
    for (const kind of ["on", "off"]) {
      const index = curves[kind].findIndex((node) => Math.abs(timeX(node.time, p.w) - p.x) < HIT && Math.abs(valueY(node.value, chartH) - p.y) < HIT);
      if (index >= 0) return { kind, index };
    }
    return null;
  };
  const refresh = (duration) => {
    current = intervals(values, curves);
    if (duration) sweep(duration);
    redraw();
  };

  canvas.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    const p = point(event);
    canvas.setPointerCapture(event.pointerId);
    const hit = hitNode(p);
    if (hit) state.drag = hit;
    else {
      state.seek = true;
      state.time = xTime(p.x, p.w);
    }
    redraw();
  });
  canvas.addEventListener("pointermove", (event) => {
    const p = point(event);
    if (state.drag) {
      const { chartH } = layout(p.w, p.h);
      moveNode(curves, state.drag.kind, state.drag.index, xTime(p.x, p.w), yValue(p.y, chartH));
      current = intervals(values, curves);
      state.sweepAt = null;
      redraw();
    } else if (state.seek) {
      state.time = xTime(p.x, p.w);
      redraw();
    } else {
      canvas.style.cursor = hitNode(p) ? "pointer" : "";
    }
  });
  const release = () => {
    if (state.drag) refresh(SWEEP_EDIT);
    state.drag = null;
    state.seek = false;
  };
  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointercancel", release);
  canvas.addEventListener("dblclick", (event) => {
    const p = point(event);
    if (hitNode(p)) return;
    const { chartH } = layout(p.w, p.h);
    const time = xTime(p.x, p.w);
    const near = ["on", "off"].find((kind) => Math.abs(valueY(valueAt(curves[kind], time), chartH) - p.y) < HIT);
    if (near && addNode(curves, near, time)) refresh(SWEEP_EDIT);
  });
  canvas.addEventListener("contextmenu", (event) => {
    const hit = hitNode(point(event));
    if (!hit) return;
    event.preventDefault();
    if (removeNode(curves, hit.kind, hit.index)) refresh(SWEEP_EDIT);
  });

  playButton.addEventListener("click", () => {
    state.playing = !state.playing;
    redraw();
  });
  scrub.addEventListener("input", () => {
    state.time = (Number(scrub.value) / SCRUB_STEPS) * DURATION;
    redraw();
  });
  if (reduced.matches) playButton.disabled = true;
  chip(controls, "Generate pedal", () => {
    current = intervals(values, curves);
    sweep(SWEEP_FULL);
    redraw();
  });
  chip(controls, "Reset curves", () => {
    const fresh = defaultCurves();
    curves.on = fresh.on;
    curves.off = fresh.off;
    refresh(SWEEP_FULL);
  });
};
