export const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");

const DEVICE_RATIO_FALLBACK = 1;
const PERCENT = 100;
const TONE_SECONDS = 0.5;
const TONE_GAIN = 0.15;
const TONE_FLOOR = 0.001;
const SEMITONES_PER_OCTAVE = 12;
const BASE_FREQ = 65.41;
const MAJOR = [0, 2, 4, 5, 7, 9, 11];

let audio = null;

export const cssVar = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

export const fontSpec = () => `${cssVar("--font-size-small")} ${cssVar("--font-family")}`;

export const palette = () => ({
  text: cssVar("--text"),
  muted: cssVar("--muted"),
  border: cssVar("--border"),
  surface: cssVar("--surface"),
  accent: cssVar("--accent"),
  bg: cssVar("--bg"),
});

export const make = (tag, className, text, parent) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  if (parent) parent.appendChild(node);
  return node;
};

export const slider = (parent, label, min, max, value, onInput, format) => {
  const wrap = make("label", "control", undefined, parent);
  const name = make("span", "control-name", label, wrap);
  const input = make("input", "", undefined, wrap);
  input.type = "range";
  input.min = min;
  input.max = max;
  input.value = value;
  const out = make("output", "control-value", "", wrap);
  const update = () => {
    out.textContent = format ? format(Number(input.value)) : input.value;
    onInput(Number(input.value));
  };
  input.addEventListener("input", update);
  update();
  return { input, name };
};

export const chip = (parent, label, onClick) => {
  const button = make("button", "chip", label, parent);
  button.type = "button";
  button.addEventListener("click", () => onClick(button));
  return button;
};

export const toggle = (parent, label, initial, onChange) => {
  const wrap = make("label", "control", undefined, parent);
  const box = make("input", "", undefined, wrap);
  box.type = "checkbox";
  box.checked = initial;
  make("span", "control-name", label, wrap);
  box.addEventListener("change", () => onChange(box.checked));
  onChange(box.checked);
  return box;
};

export const freqOfWhite = (index) => BASE_FREQ * 2 ** ((MAJOR[index % MAJOR.length] + SEMITONE_OFFSET(index)) / SEMITONES_PER_OCTAVE);

const SEMITONE_OFFSET = (index) => SEMITONES_PER_OCTAVE * Math.floor(index / MAJOR.length);

export const whiteIndexOfPitch = (pitch) => {
  const octave = Math.floor(pitch / SEMITONES_PER_OCTAVE);
  return MAJOR.indexOf(pitch % SEMITONES_PER_OCTAVE) + octave * MAJOR.length;
};

export const tone = (freq) => {
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = "triangle";
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(TONE_GAIN, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(TONE_FLOOR, audio.currentTime + TONE_SECONDS);
    osc.connect(gain).connect(audio.destination);
    osc.start();
    osc.stop(audio.currentTime + TONE_SECONDS);
  } catch (err) {
    return;
  }
};

export const animate = (canvas, draw) => {
  const ctx = canvas.getContext("2d");
  const start = performance.now();
  let raf = 0;
  let visible = false;

  const fit = () => {
    const ratio = window.devicePixelRatio || DEVICE_RATIO_FALLBACK;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
    }
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    return [width, height];
  };

  const frame = (now) => {
    const [width, height] = fit();
    ctx.clearRect(0, 0, width, height);
    draw(ctx, width, height, (now - start) / 1000, palette());
    if (visible && !reduced.matches) raf = requestAnimationFrame(frame);
  };

  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    cancelAnimationFrame(raf);
    if (visible) raf = requestAnimationFrame(frame);
  }).observe(canvas);

  return () => requestAnimationFrame(frame);
};

export const percent = (fraction) => fraction * PERCENT;
