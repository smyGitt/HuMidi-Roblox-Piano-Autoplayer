import { fireEvent, render, screen, within } from "@testing-library/react";
import { ArrowDownIcon, ArrowLineLeftIcon, FootprintsIcon, ListIcon, PianoKeysIcon } from "@phosphor-icons/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { VisualizerOptions } from "./VisualizerOptions";
import { VisualizerExtendProvider } from "../state/VisualizerPanelContext";

const settings = vi.hoisted(() => ({
  showTimeline: true,
  visualizerHorizontal: true,
  showPiano: true,
  showPianoPedal: true,
  setShowTimeline: vi.fn(),
  setVisualizerHorizontal: vi.fn(),
  setShowPiano: vi.fn(),
  setShowPianoPedal: vi.fn(),
}));
vi.mock("../state/AppSettingsContext", () => ({ useAppSettings: () => settings }));

beforeEach(() => {
  settings.showTimeline = true;
  settings.visualizerHorizontal = true;
  settings.showPiano = true;
  settings.showPianoPedal = true;
  settings.setShowTimeline.mockReset();
  settings.setVisualizerHorizontal.mockReset();
  settings.setShowPiano.mockReset();
  settings.setShowPianoPedal.mockReset();
});

function optionsButton() {
  return screen.getByRole("button", { name: "Visualizer options" });
}

function open() {
  fireEvent.click(optionsButton());
  return screen.getByRole("group", { name: "Visualizer settings" });
}

function pathsOf(html: string): string[] {
  return [...html.matchAll(/ d="([^"]+)"/g)].map((match) => match[1]);
}

function expectedPaths(element: React.ReactElement): string[] {
  const { container, unmount } = render(element);
  const paths = pathsOf(container.innerHTML);
  unmount();
  return paths;
}

describe("VisualizerOptions dropdown", () => {
  it("is closed at first, with a collapsed options button", () => {
    render(<VisualizerOptions />);
    expect(optionsButton().getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("group", { name: "Visualizer settings" })).toBeNull();
  });

  it("opens under the options button, which reports it is expanded", () => {
    render(<VisualizerOptions />);
    const group = open();
    expect(optionsButton().getAttribute("aria-expanded")).toBe("true");
    expect(group.parentElement).toBe(optionsButton().parentElement);
  });

  it("holds five icon-only toggles, each with a name and a tooltip and no visible text", () => {
    render(<VisualizerOptions />);
    const group = open();
    const names = ["Show timeline", "Horizontal scrolling", "Show piano", "Show pedal", "Auto extend"];
    const buttons = within(group).getAllByRole("button");
    expect(buttons.map((b) => b.getAttribute("aria-label"))).toEqual(names);
    expect(buttons.map((b) => b.getAttribute("title"))).toEqual(names);
    for (const button of buttons) {
      expect(button.textContent).toBe("");
      expect(button.querySelector("svg")).not.toBeNull();
    }
  });

  it("draws List, Arrow Down, Piano Keys fill and Footprints fill", () => {
    render(<VisualizerOptions />);
    const group = open();
    const html = (name: string) => within(group).getByRole("button", { name }).innerHTML;
    expect(pathsOf(html("Show timeline"))).toEqual(expectedPaths(<ListIcon />));
    expect(pathsOf(html("Horizontal scrolling"))).toEqual(expectedPaths(<ArrowDownIcon />));
    expect(pathsOf(html("Show piano"))).toEqual(expectedPaths(<PianoKeysIcon weight="fill" />));
    expect(pathsOf(html("Show pedal"))).toEqual(expectedPaths(<FootprintsIcon weight="fill" />));
  });

  it("shows each toggle's current state with aria-pressed", () => {
    settings.showTimeline = false;
    settings.showPianoPedal = false;
    render(<VisualizerOptions />);
    const group = open();
    const pressed = (name: string) => within(group).getByRole("button", { name }).getAttribute("aria-pressed");
    expect(pressed("Show timeline")).toBe("false");
    expect(pressed("Horizontal scrolling")).toBe("true");
    expect(pressed("Show piano")).toBe("true");
    expect(pressed("Show pedal")).toBe("false");
  });

  it("turns each setting over with its own setter", () => {
    render(<VisualizerOptions />);
    const group = open();
    fireEvent.click(within(group).getByRole("button", { name: "Show timeline" }));
    fireEvent.click(within(group).getByRole("button", { name: "Horizontal scrolling" }));
    fireEvent.click(within(group).getByRole("button", { name: "Show piano" }));
    fireEvent.click(within(group).getByRole("button", { name: "Show pedal" }));
    expect(settings.setShowTimeline).toHaveBeenCalledWith(false);
    expect(settings.setVisualizerHorizontal).toHaveBeenCalledWith(false);
    expect(settings.setShowPiano).toHaveBeenCalledWith(false);
    expect(settings.setShowPianoPedal).toHaveBeenCalledWith(false);
  });

  it("turns a setting that is off back on", () => {
    settings.showPiano = false;
    render(<VisualizerOptions />);
    fireEvent.click(within(open()).getByRole("button", { name: "Show piano" }));
    expect(settings.setShowPiano).toHaveBeenCalledWith(true);
  });

  it("keeps the dropdown open after toggling a setting", () => {
    render(<VisualizerOptions />);
    fireEvent.click(within(open()).getByRole("button", { name: "Show piano" }));
    expect(screen.getByRole("group", { name: "Visualizer settings" })).toBeInTheDocument();
  });

  it("points the arrow down while horizontal scrolling is off and sideways while it is on", () => {
    settings.visualizerHorizontal = false;
    const { unmount } = render(<VisualizerOptions />);
    const off = within(open()).getByRole("button", { name: "Horizontal scrolling" });
    expect(off.className).not.toContain("visualizer-options__arrow--sideways");
    expect(off.querySelector(".visualizer-options__arrow--sideways")).toBeNull();
    unmount();
    settings.visualizerHorizontal = true;
    render(<VisualizerOptions />);
    const on = within(open()).getByRole("button", { name: "Horizontal scrolling" });
    expect(on.querySelector(".visualizer-options__arrow--sideways")).not.toBeNull();
  });

  it("marks the toggles that are on, so they can take the accent color", () => {
    settings.showPiano = false;
    render(<VisualizerOptions />);
    const group = open();
    expect(within(group).getByRole("button", { name: "Show timeline" }).className).toContain("visualizer-options__toggle--on");
    expect(within(group).getByRole("button", { name: "Show piano" }).className).not.toContain("visualizer-options__toggle--on");
  });

  it("closes when the options button is pressed again", () => {
    render(<VisualizerOptions />);
    open();
    fireEvent.click(optionsButton());
    expect(screen.queryByRole("group", { name: "Visualizer settings" })).toBeNull();
    expect(optionsButton().getAttribute("aria-expanded")).toBe("false");
  });

  it("closes on Escape and gives focus back to the options button", () => {
    render(<VisualizerOptions />);
    open();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("group", { name: "Visualizer settings" })).toBeNull();
    expect(document.activeElement).toBe(optionsButton());
  });

  it("closes on a click outside, and stays open for a click inside", () => {
    render(
      <div>
        <button>elsewhere</button>
        <VisualizerOptions />
      </div>,
    );
    const group = open();
    fireEvent.mouseDown(within(group).getByRole("button", { name: "Show piano" }));
    expect(screen.getByRole("group", { name: "Visualizer settings" })).toBeInTheDocument();
    fireEvent.mouseDown(screen.getByRole("button", { name: "elsewhere" }));
    expect(screen.queryByRole("group", { name: "Visualizer settings" })).toBeNull();
  });

  it("ignores other keys and stops listening once closed", () => {
    const removed = vi.spyOn(document, "removeEventListener");
    render(<VisualizerOptions />);
    open();
    fireEvent.keyDown(document, { key: "a" });
    expect(screen.getByRole("group", { name: "Visualizer settings" })).toBeInTheDocument();
    fireEvent.click(optionsButton());
    expect(removed.mock.calls.map((call) => call[0])).toEqual(expect.arrayContaining(["mousedown", "keydown"]));
    removed.mockRestore();
  });

  it("marks the options button open so the panel keeps it in view", () => {
    render(<VisualizerOptions />);
    expect(optionsButton().parentElement?.className).not.toContain("visualizer-options--open");
    open();
    expect(optionsButton().parentElement?.className).toContain("visualizer-options--open");
  });

  it("has an Auto extend toggle with the extend icon that reflects and flips the AUTO mode", () => {
    const toggleAuto = vi.fn();
    const state = (mode: "manual" | "auto") => ({ mode, extended: false, toggleExtend: vi.fn(), toggleAuto });
    const { unmount } = render(
      <VisualizerExtendProvider value={state("manual")}>
        <VisualizerOptions />
      </VisualizerExtendProvider>,
    );
    let button = within(open()).getByRole("button", { name: "Auto extend" });
    expect(button.getAttribute("aria-pressed")).toBe("false");
    expect(pathsOf(button.innerHTML)).toEqual(expectedPaths(<ArrowLineLeftIcon weight="fill" />));
    expect(button.querySelector(".auto-badge")).toBeNull();
    fireEvent.click(button);
    expect(toggleAuto).toHaveBeenCalledTimes(1);
    unmount();
    render(
      <VisualizerExtendProvider value={state("auto")}>
        <VisualizerOptions />
      </VisualizerExtendProvider>,
    );
    button = within(open()).getByRole("button", { name: "Auto extend" });
    expect(button.getAttribute("aria-pressed")).toBe("true");
  });
});
