export const EDGE_MARGIN = 8;

export interface PopupRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface PopupFit {
  dx: number;
  above: boolean;
}

export const NO_SHIFT: PopupFit = { dx: 0, above: false };

export function fitInside(rect: PopupRect, bounds: PopupRect): PopupFit {
  let dx = 0;
  const rightLimit = bounds.right - EDGE_MARGIN;
  const leftLimit = bounds.left + EDGE_MARGIN;
  if (rect.right > rightLimit) dx = rightLimit - rect.right;
  if (rect.left + dx < leftLimit) dx = leftLimit - rect.left;
  const above = rect.bottom > bounds.bottom - EDGE_MARGIN;
  return dx === 0 && !above ? NO_SHIFT : { dx, above };
}

export function fitToViewport(rect: PopupRect, viewport: { width: number; height: number }): PopupFit {
  return fitInside(rect, { left: 0, top: 0, right: viewport.width, bottom: viewport.height });
}
