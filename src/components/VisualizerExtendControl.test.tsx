import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { VisualizerExtendControl } from "./VisualizerExtendControl";
import { VisualizerExtendProvider, type VisualizerExtendState } from "../state/VisualizerPanelContext";

function setup(overrides: Partial<VisualizerExtendState> = {}) {
  const state: VisualizerExtendState = {
    mode: "manual",
    extended: false,
    toggleExtend: vi.fn(),
    toggleAuto: vi.fn(),
    ...overrides,
  };
  const view = render(
    <VisualizerExtendProvider value={state}>
      <VisualizerExtendControl />
    </VisualizerExtendProvider>,
  );
  return { state, ...view };
}

describe("VisualizerExtendControl", () => {
  it("is one icon-only button with no visible text", () => {
    setup();
    const button = screen.getByRole("button");
    expect(button.textContent).toBe("");
    expect(button.querySelector("svg")).not.toBeNull();
  });

  it("offers to extend left while retracted, and to retract while extended", () => {
    const retracted = setup();
    const icon = screen.getByRole("button").innerHTML;
    expect(screen.getByRole("button", { name: "Extend visualizer left" }).getAttribute("aria-pressed")).toBe("false");
    retracted.unmount();
    setup({ extended: true });
    expect(screen.getByRole("button", { name: "Retract visualizer" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button").innerHTML).not.toBe(icon);
  });

  it("toggles on every press", () => {
    const { state } = setup();
    fireEvent.click(screen.getByRole("button"));
    fireEvent.click(screen.getByRole("button"));
    expect(state.toggleExtend).toHaveBeenCalledTimes(2);
  });

  it("looks the same in AUTO mode as in manual mode, in both states", () => {
    for (const extended of [false, true]) {
      const manual = setup({ extended });
      const before = screen.getByRole("button").outerHTML;
      manual.unmount();
      setup({ mode: "auto", extended });
      expect(screen.getByRole("button").outerHTML).toBe(before);
      expect(screen.getByRole("button").querySelectorAll("svg")).toHaveLength(1);
      cleanup();
    }
  });
});
