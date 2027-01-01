import { animate, chip, fontSpec, make, reduced, slider } from "./common.js";
import { HIGH, LOW } from "./keys.js";
import { clock, vizColors } from "./player.js";
import { BEAT, BPM, DURATION, NOTES } from "./song.js";

const KEYS = "1234567890qwertyuiopasdfghjklzxcvbnm";
const ROWS = ["1234567890", "qwertyuiop", "asdfghjkl", "zxcvbnm"];
const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const OCTAVE = 12;
const BASE = 36;
const SLOT = BEAT / 2;
const TOKEN = /\[[^\]]+\]|\S/g;
const PAD = 8;
const SCRUB_STEPS = 1000;
const TYPE_STEP = 7;
const TYPE_MS = 24;
const PREVIEW_SLOTS = 24;
const BPM_MIN = 40;
const BPM_MAX = 200;
const EPS = 0.001;

const midiOf = (letter) => {
  const index = KEYS.indexOf(letter);
  return index < 0 ? null : BASE + MAJOR[index % MAJOR.length] + OCTAVE * Math.floor(index / MAJOR.length);
};
const letterOf = (midi) => {
  const octave = Math.floor((midi - BASE) / OCTAVE);
  const degree = MAJOR.indexOf((midi - BASE) % OCTAVE);
  return degree < 0 ? null : KEYS[degree + octave * MAJOR.length];
};

const sheetFor = (slots) => {
  const tokens = [];
  for (let slot = 0; slot < slots; slot += 1) {
    const letters = NOTES.filter((note) => Math.abs(note.start - slot * SLOT) < EPS)
      .map((note) => letterOf(note.pitch))
      .filter(Boolean)
      .sort((a, b) => KEYS.indexOf(a) - KEYS.indexOf(b));
    if (letters.length) tokens.push(letters.length > 1 ? `[${letters.join("")}]` : letters[0]);
  }
  return tokens.join(" ");
};

const parse = (text) =>
  (text.match(TOKEN) || []).map((token) =>
    [...token.replace(/[[\]]/g, "")].map(midiOf).filter((midi) => midi !== null),
  );

export const translator = (root) => {
  const sheet = make("textarea", "sheet", undefined, root);
  sheet.rows = 3;
  sheet.value = sheetFor(PREVIEW_SLOTS);
  sheet.setAttribute("aria-label", "Virtual Piano sheet");
  const tokensView = make("p", "tokens", undefined, root);
  const wrap = make("div", "viz viz-flat", undefined, root);
  wrap.dataset.theme = "teto";
  const canvas = make("canvas", "viz-canvas viz-translate", undefined, wrap);
  const letters = make("div", "letters", undefined, wrap);
  const lit = new Map();
  ROWS.forEach((row) => {
    const line = make("div", "letter-row", undefined, letters);
    [...row].forEach((letter) => lit.set(letter, make("span", "letter", letter, line)));
  });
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

  const state = { time: 0, playing: !reduced.matches, bpm: BPM, tokens: parse(sheet.value), typing: 0 };
  let last = 0;
  let shownIndex = -1;

  const slotSeconds = () => (SLOT * BPM) / state.bpm;
  const total = () => Math.max(state.tokens.length * slotSeconds(), slotSeconds());

  const renderTokens = () => {
    tokensView.replaceChildren();
    (sheet.value.match(TOKEN) || []).forEach((token, index) => {
      const span = make("span", "token", token, tokensView);
      span.dataset.index = index;
      span.tabIndex = 0;
      span.addEventListener("click", () => {
        state.time = index * slotSeconds();
        redraw();
      });
    });
    shownIndex = -1;
  };

  const redraw = animate(canvas, (ctx, width, height, seconds) => {
    const colors = vizColors(wrap);
    const delta = seconds - last;
    last = seconds;
    if (state.playing && delta > 0 && delta < 1) state.time = (state.time + delta) % total();
    const per = slotSeconds();
    const index = Math.min(Math.floor(state.time / per), state.tokens.length - 1);
    const rows = HIGH - LOW + 1;
    const rowH = (height - PAD * 2) / rows;
    const x = (slot) => PAD + (slot / Math.max(state.tokens.length, 1)) * (width - PAD * 2);
    ctx.fillStyle = colors.bg;
    ctx.fillRect(0, 0, width, height);
    state.tokens.forEach((chord, slot) => {
      chord.forEach((midi) => {
        ctx.fillStyle = slot === index ? colors.pressed : midi < BASE + OCTAVE * 2 ? colors.left : colors.right;
        ctx.fillRect(x(slot), height - PAD - (midi - LOW + 1) * rowH, Math.max(x(slot + 1) - x(slot) - 1, 2), Math.max(rowH, 2));
      });
    });
    ctx.fillStyle = colors.progress;
    ctx.fillRect(PAD + (state.time / total()) * (width - PAD * 2) - 1, 0, 2, height);
    ctx.font = fontSpec();
    ctx.fillStyle = colors.text;
    ctx.fillText("Each key press in the sheet becomes a note, in order.", PAD, rowH * 2 + PAD);
    if (index !== shownIndex) {
      shownIndex = index;
      lit.forEach((node) => node.classList.remove("lit"));
      (state.tokens[index] || []).forEach((midi) => lit.get(letterOf(midi))?.classList.add("lit"));
      tokensView.querySelectorAll(".token").forEach((span, position) => span.classList.toggle("active", position === index));
    }
    if (document.activeElement !== scrub) scrub.value = Math.round((state.time / total()) * SCRUB_STEPS);
    stamp.textContent = `${clock(state.time)} / ${clock(total())}`;
    playButton.textContent = state.playing ? "Pause" : "Play";
    info.textContent = `${state.tokens.length} steps at ${state.bpm} BPM. Edit the sheet and the notes change with it.`;
  });

  const reparse = () => {
    state.tokens = parse(sheet.value);
    state.time = Math.min(state.time, total());
    renderTokens();
    redraw();
  };
  sheet.addEventListener("input", reparse);
  playButton.addEventListener("click", () => {
    state.playing = !state.playing;
    redraw();
  });
  scrub.addEventListener("input", () => {
    state.time = (Number(scrub.value) / SCRUB_STEPS) * total();
    redraw();
  });
  if (reduced.matches) playButton.disabled = true;
  slider(controls, "Tempo", BPM_MIN, BPM_MAX, BPM, (value) => {
    const ratio = total() ? state.time / total() : 0;
    state.bpm = value;
    state.time = ratio * total();
    redraw();
  }, (value) => `${value} BPM`);
  chip(controls, "Export the song", () => {
    const full = sheetFor(Math.round(DURATION / SLOT));
    window.clearInterval(state.typing);
    sheet.value = "";
    let length = 0;
    state.typing = window.setInterval(() => {
      length = Math.min(length + TYPE_STEP, full.length);
      sheet.value = full.slice(0, length);
      sheet.scrollTop = sheet.scrollHeight;
      reparse();
      if (length >= full.length) window.clearInterval(state.typing);
    }, reduced.matches ? 0 : TYPE_MS);
  });
  chip(controls, "Back to the short sheet", () => {
    window.clearInterval(state.typing);
    sheet.value = sheetFor(PREVIEW_SLOTS);
    reparse();
  });
  renderTokens();
};
