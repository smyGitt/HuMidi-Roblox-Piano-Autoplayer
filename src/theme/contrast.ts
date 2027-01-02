export const MIN_TEXT_CONTRAST = 4.5;

const HEX_PATTERN = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;
const SHORT_HEX_LENGTH = 3;
const CHANNEL_MAX = 255;
const LINEAR_THRESHOLD = 0.03928;
const LINEAR_DIVISOR = 12.92;
const GAMMA_OFFSET = 0.055;
const GAMMA_SCALE = 1.055;
const GAMMA = 2.4;
const RED_WEIGHT = 0.2126;
const GREEN_WEIGHT = 0.7152;
const BLUE_WEIGHT = 0.0722;
const FLARE = 0.05;

function parse(color: string): [number, number, number] | null {
  const match = HEX_PATTERN.exec(color.trim());
  if (!match) return null;
  let digits = match[1];
  if (digits.length === SHORT_HEX_LENGTH) digits = [...digits].map((d) => d + d).join("");
  const value = parseInt(digits, 16);
  return [(value >> 16) & CHANNEL_MAX, (value >> 8) & CHANNEL_MAX, value & CHANNEL_MAX];
}

function linear(channel: number): number {
  const c = channel / CHANNEL_MAX;
  return c <= LINEAR_THRESHOLD ? c / LINEAR_DIVISOR : ((c + GAMMA_OFFSET) / GAMMA_SCALE) ** GAMMA;
}

function luminance([r, g, b]: [number, number, number]): number {
  return RED_WEIGHT * linear(r) + GREEN_WEIGHT * linear(g) + BLUE_WEIGHT * linear(b);
}

export function contrastRatio(a: string, b: string): number | null {
  const first = parse(a);
  const second = parse(b);
  if (!first || !second) return null;
  const [light, dark] = [luminance(first), luminance(second)].sort((x, y) => y - x);
  return (light + FLARE) / (dark + FLARE);
}

export function accentContrast(accent: string, text: string, background: string): string {
  const textRatio = contrastRatio(accent, text);
  if (textRatio === null || textRatio >= MIN_TEXT_CONTRAST) return text;
  const backgroundRatio = contrastRatio(accent, background);
  if (backgroundRatio === null) return text;
  return backgroundRatio > textRatio ? background : text;
}
