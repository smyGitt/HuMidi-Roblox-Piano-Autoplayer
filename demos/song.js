export const BPM = 96;
export const BEAT = 60 / BPM;
export const BEATS_PER_BAR = 4;
export const BAR = BEAT * BEATS_PER_BAR;

const MAJOR = [0, 4, 7, 12];
const MINOR = [0, 3, 7, 12];
const ARPEGGIO = [0, 1, 2, 1, 2, 3, 2, 1];
const EIGHTHS_PER_BAR = 8;
const OCTAVE = 12;
const FIFTH = 7;
const ACCENT = 0.85;
const SOFT = 0.6;
const BASS = 0.7;
const HALF_BAR_BEATS = 2;
const BARS = [
  [60, MAJOR],
  [57, MINOR],
  [65, MAJOR],
  [67, MAJOR],
  [60, MAJOR],
  [57, MINOR],
  [62, MINOR],
  [67, MAJOR],
];

const build = () => {
  const notes = [];
  BARS.forEach(([root, tones], bar) => {
    const origin = bar * BAR;
    notes.push({ pitch: root - OCTAVE, start: origin, dur: HALF_BAR_BEATS * BEAT, hand: "L", vel: BASS });
    notes.push({ pitch: root - OCTAVE + FIFTH, start: origin + HALF_BAR_BEATS * BEAT, dur: HALF_BAR_BEATS * BEAT, hand: "L", vel: BASS });
    ARPEGGIO.forEach((step, i) => {
      notes.push({
        pitch: root + tones[step],
        start: origin + (i * BEAT) / 2,
        dur: BEAT / 2,
        hand: "R",
        vel: i % (EIGHTHS_PER_BAR / 2) === 0 ? ACCENT : SOFT,
      });
    });
    notes.push({ pitch: root + OCTAVE, start: origin, dur: HALF_BAR_BEATS * BEAT, hand: "R", vel: ACCENT });
    notes.push({ pitch: root + tones[1] + OCTAVE, start: origin + HALF_BAR_BEATS * BEAT, dur: HALF_BAR_BEATS * BEAT, hand: "R", vel: SOFT });
  });
  return notes.sort((a, b) => a.start - b.start || a.pitch - b.pitch);
};

export const NOTES = build();
export const BAR_COUNT = BARS.length;
export const DURATION = BAR_COUNT * BAR;
export const barStarts = () => BARS.map((_, bar) => bar * BAR);
