const NAMES = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];

/** Suffix and semitones above the root. Earlier entries win when two fit. */
const CHORDS: [string, number[]][] = [
  ["", [0, 4, 7]],
  ["m", [0, 3, 7]],
  ["dim", [0, 3, 6]],
  ["aug", [0, 4, 8]],
  ["sus4", [0, 5, 7]],
  ["sus2", [0, 2, 7]],
  ["7", [0, 4, 7, 10]],
  ["maj7", [0, 4, 7, 11]],
  ["m7", [0, 3, 7, 10]],
  ["m(maj7)", [0, 3, 7, 11]],
  ["m7b5", [0, 3, 6, 10]],
  ["dim7", [0, 3, 6, 9]],
  ["6", [0, 4, 7, 9]],
  ["m6", [0, 3, 7, 9]],
  ["add9", [0, 2, 4, 7]],
  ["m(add9)", [0, 2, 3, 7]],
  ["7sus4", [0, 5, 7, 10]],
  ["9", [0, 2, 4, 7, 10]],
  ["maj9", [0, 2, 4, 7, 11]],
  ["m9", [0, 2, 3, 7, 10]],
  // The fifth is often left out of sevenths.
  ["7", [0, 4, 10]],
  ["maj7", [0, 4, 11]],
  ["m7", [0, 3, 10]],
];

const INTERVALS = [
  "octave",
  "minor 2nd",
  "major 2nd",
  "minor 3rd",
  "major 3rd",
  "perfect 4th",
  "tritone",
  "perfect 5th",
  "minor 6th",
  "major 6th",
  "minor 7th",
  "major 7th",
];

/** What the held keys make: a note, an interval, a chord, or nothing known. */
export function describeChord(pitches: readonly number[]): string {
  if (pitches.length === 0) return "";
  const sorted = [...pitches].sort((a, b) => a - b);
  const bass = sorted[0] % 12;
  const classes = [...new Set(sorted.map((p) => p % 12))];
  if (classes.length === 1) {
    return sorted.length === 1 ? NAMES[bass] : `${NAMES[bass]} (octave)`;
  }
  if (classes.length === 2) {
    const other = classes.find((c) => c !== bass)!;
    return `${NAMES[bass]} – ${NAMES[other]} · ${INTERVALS[(other - bass + 12) % 12]}`;
  }
  // The bass as root first, so C E G A reads as C6 and A C E G as Am7.
  for (const root of [bass, ...classes.filter((c) => c !== bass)]) {
    const shape = classes.map((c) => (c - root + 12) % 12).sort((a, b) => a - b);
    const found = CHORDS.find(([, steps]) => steps.join() === shape.join());
    if (found) return `${NAMES[root]}${found[0]}${root === bass ? "" : `/${NAMES[bass]}`}`;
  }
  return classes.map((c) => NAMES[c]).join(" ");
}
