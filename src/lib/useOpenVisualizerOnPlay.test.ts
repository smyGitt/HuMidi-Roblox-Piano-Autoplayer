import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useOpenVisualizerOnPlay } from "./useOpenVisualizerOnPlay";

interface Props {
  running: boolean;
  enabled: boolean;
  panelOpen: boolean;
  canOpen: () => boolean;
}

const open = vi.fn();

function mount(initial: Partial<Props> = {}) {
  const base: Props = { running: false, enabled: true, panelOpen: false, canOpen: () => true, ...initial };
  return renderHook((props: Props) => useOpenVisualizerOnPlay({ ...props, open }), { initialProps: base });
}

beforeEach(() => {
  open.mockReset();
});

describe("useOpenVisualizerOnPlay", () => {
  it("does nothing while nothing plays", () => {
    mount();
    expect(open).not.toHaveBeenCalled();
  });

  it("opens the panel when playback starts", () => {
    const view = mount();
    view.rerender({ running: true, enabled: true, panelOpen: false, canOpen: () => true });
    expect(open).toHaveBeenCalledTimes(1);
  });

  it("does not open it again while playback keeps running", () => {
    const view = mount();
    view.rerender({ running: true, enabled: true, panelOpen: false, canOpen: () => true });
    view.rerender({ running: true, enabled: true, panelOpen: false, canOpen: () => true });
    view.rerender({ running: true, enabled: true, panelOpen: false, canOpen: () => true });
    expect(open).toHaveBeenCalledTimes(1);
  });

  it("leaves a panel the user closed by hand closed for the rest of that playback", () => {
    const view = mount();
    view.rerender({ running: true, enabled: true, panelOpen: false, canOpen: () => true });
    view.rerender({ running: true, enabled: true, panelOpen: true, canOpen: () => true });
    view.rerender({ running: true, enabled: true, panelOpen: false, canOpen: () => true });
    expect(open).toHaveBeenCalledTimes(1);
  });

  it("opens it again on the next start after a pause or a stop", () => {
    const view = mount();
    view.rerender({ running: true, enabled: true, panelOpen: false, canOpen: () => true });
    view.rerender({ running: false, enabled: true, panelOpen: false, canOpen: () => true });
    view.rerender({ running: true, enabled: true, panelOpen: false, canOpen: () => true });
    expect(open).toHaveBeenCalledTimes(2);
  });

  it("does not open a panel that is already open", () => {
    const view = mount({ panelOpen: true });
    view.rerender({ running: true, enabled: true, panelOpen: true, canOpen: () => true });
    expect(open).not.toHaveBeenCalled();
  });

  it("does nothing when the setting is off", () => {
    const view = mount({ enabled: false });
    view.rerender({ running: true, enabled: false, panelOpen: false, canOpen: () => true });
    expect(open).not.toHaveBeenCalled();
  });

  it("does not force the panel open when the window cannot hold it", () => {
    const canOpen = vi.fn(() => false);
    const view = mount({ canOpen });
    view.rerender({ running: true, enabled: true, panelOpen: false, canOpen });
    expect(canOpen).toHaveBeenCalled();
    expect(open).not.toHaveBeenCalled();
  });

  it("does not ask the window question when there is nothing to open", () => {
    const canOpen = vi.fn(() => true);
    const view = mount({ canOpen, enabled: false });
    view.rerender({ running: true, enabled: false, panelOpen: false, canOpen });
    expect(canOpen).not.toHaveBeenCalled();
  });

  it("opens when playback is already running as the hook first mounts", () => {
    mount({ running: true });
    expect(open).toHaveBeenCalledTimes(1);
  });

  it("uses the latest setting at the moment playback starts", () => {
    const view = mount({ enabled: false });
    view.rerender({ running: false, enabled: true, panelOpen: false, canOpen: () => true });
    view.rerender({ running: true, enabled: true, panelOpen: false, canOpen: () => true });
    expect(open).toHaveBeenCalledTimes(1);
  });
});
