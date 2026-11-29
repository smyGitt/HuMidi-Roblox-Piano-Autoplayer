const FULL = 100;
const HALF = 50;

export const CENTER_LIGHT = { x: HALF, y: HALF };

interface LightRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

function percentAlong(offset: number, size: number): number {
  if (size === 0) return HALF;
  return Math.min(FULL, Math.max(0, (offset / size) * FULL));
}

export const MAX_TILT_DEGREES = 8;

export function pointerTilt(light: { x: number; y: number }) {
  const lean = (percent: number) => ((percent - HALF) / HALF) * MAX_TILT_DEGREES;
  return { x: -lean(light.y) + 0, y: lean(light.x) + 0 };
}

export function pointerLight(rect: LightRect, clientX: number, clientY: number) {
  return {
    x: percentAlong(clientX - rect.left, rect.width),
    y: percentAlong(clientY - rect.top, rect.height),
  };
}
