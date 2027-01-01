const PROBE_ATTRIBUTE = "data-layout-probe";
const REQUIRED_WIDTH_TOKEN = "var(--visualizer-panel-collapse-width)";

export function visualizerPanelFits(windowWidth: number, requiredWidth: number): boolean {
  if (!Number.isFinite(requiredWidth) || requiredWidth <= 0) return true;
  return windowWidth >= requiredWidth;
}

export function measureRequiredWidth(): number {
  const probe = document.createElement("div");
  probe.setAttribute(PROBE_ATTRIBUTE, "");
  probe.style.position = "absolute";
  probe.style.visibility = "hidden";
  probe.style.pointerEvents = "none";
  probe.style.width = REQUIRED_WIDTH_TOKEN;
  document.body.appendChild(probe);
  const width = probe.offsetWidth;
  probe.remove();
  return width;
}
