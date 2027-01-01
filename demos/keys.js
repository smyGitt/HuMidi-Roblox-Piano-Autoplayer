export const LOW = 45;
export const HIGH = 84;

const BLACK_STEPS = [1, 3, 6, 8, 10];
const OCTAVE = 12;
const BLACK_WIDTH = 0.6;
const HALF = 2;

export const isBlack = (midi) => BLACK_STEPS.includes(midi % OCTAVE);

const whites = [];
for (let midi = LOW; midi <= HIGH; midi += 1) {
  if (!isBlack(midi)) whites.push(midi);
}

export const WHITE_COUNT = whites.length;

export const keyRect = (midi, width) => {
  const whiteWidth = width / WHITE_COUNT;
  if (!isBlack(midi)) return { x: whites.indexOf(midi) * whiteWidth, w: whiteWidth, black: false };
  const lower = whites.indexOf(midi - 1);
  const blackWidth = whiteWidth * BLACK_WIDTH;
  return { x: (lower + 1) * whiteWidth - blackWidth / HALF, w: blackWidth, black: true };
};

export const drawKeys = (ctx, width, top, height, pressed, colors) => {
  const blackHeight = height * 0.62;
  for (let midi = LOW; midi <= HIGH; midi += 1) {
    if (isBlack(midi)) continue;
    const rect = keyRect(midi, width);
    ctx.fillStyle = pressed.has(midi) ? colors.pressed : colors.keyWhite;
    ctx.fillRect(rect.x, top, rect.w - 1, height);
  }
  for (let midi = LOW; midi <= HIGH; midi += 1) {
    if (!isBlack(midi)) continue;
    const rect = keyRect(midi, width);
    ctx.fillStyle = pressed.has(midi) ? colors.pressed : colors.keyBlack;
    ctx.fillRect(rect.x, top, rect.w, blackHeight);
  }
};
