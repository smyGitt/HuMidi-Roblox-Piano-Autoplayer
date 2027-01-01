import { BAR, BAR_COUNT, BEAT, DURATION, barStarts } from "./song.js";
import { seeded } from "./random.js";

export const FPS = 20;
export const MIN_GAP = 0.3;

const FRAMES = Math.round(DURATION * FPS);
const BASE = 0.82;
const BAR_DIP = 0.8;
const BAR_DIP_WIDTH = 0.4;
const HALF_DIP = 0.32;
const HALF_DIP_WIDTH = 0.3;
const NOISE = 0.1;
const FLOOR = 0.02;
const HALF_BAR_BEATS = 2;
const NOISE_SEED = 5;

export const confidence = () => {
  const noise = seeded(FRAMES, NOISE_SEED);
  const bars = barStarts();
  return Array.from({ length: FRAMES }, (_, frame) => {
    if (frame === 0) return 0;
    const time = frame / FPS;
    const barDistance = Math.min(...bars.slice(1).map((start) => Math.abs(time - start)));
    const halfDistance = Math.min(...bars.map((start) => Math.abs(time - (start + HALF_BAR_BEATS * BEAT))));
    const dip = Math.max(0, 1 - barDistance / BAR_DIP_WIDTH) * BAR_DIP + Math.max(0, 1 - halfDistance / HALF_DIP_WIDTH) * HALF_DIP;
    return Math.min(Math.max(BASE - dip + (noise[frame] - 0.5) * NOISE, FLOOR), 1);
  });
};

export const defaultCurves = () => ({
  on: [{ time: 0, value: 0.55 }, { time: DURATION, value: 0.55 }],
  off: [{ time: 0, value: 0.3 }, { time: DURATION, value: 0.3 }],
});

export const valueAt = (nodes, time) => {
  if (time <= nodes[0].time) return nodes[0].value;
  const last = nodes[nodes.length - 1];
  if (time >= last.time) return last.value;
  const index = nodes.findIndex((node) => node.time > time);
  const a = nodes[index - 1];
  const b = nodes[index];
  return a.value + ((b.value - a.value) * (time - a.time)) / (b.time - a.time);
};

export const thresholdsAt = (curves, time) => {
  const on = valueAt(curves.on, time);
  return { on, off: Math.min(valueAt(curves.off, time), on) };
};

export const intervals = (values, curves) => {
  const result = [];
  let start = null;
  for (let frame = 1; frame < values.length; frame += 1) {
    if (values[frame] === 0) continue;
    const time = frame / FPS;
    const { on, off } = thresholdsAt(curves, time);
    if (start === null && values[frame] > on) start = time;
    else if (start !== null && values[frame] <= off) {
      result.push([start, time]);
      start = null;
    }
  }
  if (start !== null) result.push([start, DURATION]);
  return result;
};

export const moveNode = (curves, kind, index, time, value) => {
  const nodes = curves[kind];
  const low = index === 0 ? 0 : nodes[index - 1].time + MIN_GAP;
  const high = index === nodes.length - 1 ? DURATION : nodes[index + 1].time - MIN_GAP;
  const nextTime = Math.min(Math.max(time, low), high);
  let nextValue = Math.min(Math.max(value, 0), 1);
  if (kind === "on") nextValue = Math.max(nextValue, valueAt(curves.off, nextTime));
  else nextValue = Math.min(nextValue, valueAt(curves.on, nextTime));
  nodes[index] = { time: nextTime, value: nextValue };
};

export const addNode = (curves, kind, time) => {
  const nodes = curves[kind];
  if (nodes.some((node) => Math.abs(node.time - time) < MIN_GAP)) return false;
  nodes.push({ time, value: valueAt(nodes, time) });
  nodes.sort((a, b) => a.time - b.time);
  return true;
};

export const removeNode = (curves, kind, index) => {
  if (curves[kind].length <= 1) return false;
  curves[kind].splice(index, 1);
  return true;
};

export const BAR_SECONDS = BAR;
export const BARS = BAR_COUNT;
