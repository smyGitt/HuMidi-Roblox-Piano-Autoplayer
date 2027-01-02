import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flatCurves } from "../../lib/thresholdCurve";
import { ThemeProvider } from "../../theme/ThemeProvider";
import { PedalThresholds, type PedalAiStats } from "./PedalThresholds";

function baseProps(overrides: Partial<Parameters<typeof PedalThresholds>[0]> = {}) {
  return {
    hasThresholds: true,
    generateEnabled: true,
    curves: flatCurves(0.6, 0.4),
    stats: null as PedalAiStats | null,
    onGenerate: vi.fn(),
    onCurvesChange: vi.fn(),
    ...overrides,
  };
}

describe("PedalThresholds", () => {
  it("shows the Generate button and hides thresholds/reset before any generation", () => {
    render(<PedalThresholds {...baseProps({ hasThresholds: false })} />);
    expect(screen.getByText("Generate pedal events")).toBeInTheDocument();
    expect(screen.queryByTitle("Reset")).not.toBeInTheDocument();
  });

  it("shows no diagnostics when stats are within normal range", () => {
    const stats: PedalAiStats = { avgDur: 0.5, minDur: 0.3, maxDur: 1.0, pressesPerMin: 20 };
    render(<PedalThresholds {...baseProps({ stats })} />);
    expect(screen.queryByText(/holds too long/i)).not.toBeInTheDocument();
  });

  it("shows no chattering warning any more, whatever the press rate or hold length", () => {
    for (const stats of [
      { avgDur: 0.5, minDur: 0.3, maxDur: 1.0, pressesPerMin: 50 },
      { avgDur: 0.1, minDur: 0.05, maxDur: 0.2, pressesPerMin: 10 },
    ] as PedalAiStats[]) {
      const { unmount } = render(<PedalThresholds {...baseProps({ stats })} />);
      expect(screen.queryByText(/chattering/i)).not.toBeInTheDocument();
      expect(screen.queryByText(/⚠/)).not.toBeInTheDocument();
      unmount();
    }
  });

  it("detects sparse/long holds and offers only the Regenerate row", () => {
    const onGenerate = vi.fn();
    const stats: PedalAiStats = { avgDur: 2, minDur: 1, maxDur: 20, pressesPerMin: 10 };
    render(<PedalThresholds {...baseProps({ stats, onGenerate })} />);
    expect(screen.getByText(/Pedal holds too long or too sparse/)).toBeInTheDocument();
    expect(screen.queryByText(/Raise Off Threshold/)).not.toBeInTheDocument();

    fireEvent.click(screen.getByText(/Regenerate/));
    expect(onGenerate).toHaveBeenCalledTimes(1);
  });

  it("detects sparse via a very low press rate even with an otherwise unremarkable max duration", () => {
    const stats: PedalAiStats = { avgDur: 1, minDur: 0.5, maxDur: 2, pressesPerMin: 1 };
    render(<PedalThresholds {...baseProps({ stats })} />);
    expect(screen.getByText(/Pedal holds too long or too sparse/)).toBeInTheDocument();
  });

  it("always shows the Regenerate button once thresholds exist, with or without a warning", () => {
    const onGenerate = vi.fn();
    const stats: PedalAiStats = { avgDur: 0.5, minDur: 0.3, maxDur: 1.0, pressesPerMin: 20 };
    render(<PedalThresholds {...baseProps({ stats, onGenerate })} />);
    fireEvent.click(screen.getByText("Regenerate"));
    expect(onGenerate).toHaveBeenCalledTimes(1);
  });

  it("does not show the Regenerate button before the first generation", () => {
    render(<PedalThresholds {...baseProps({ hasThresholds: false })} />);
    expect(screen.queryByText("Regenerate")).not.toBeInTheDocument();
  });

  it("shows the threshold chart only when a confidence curve is available", () => {
    const confidence = { values: [0, 0.5, 0.8], fps: 50 };
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    const { container, rerender } = render(<PedalThresholds {...baseProps({ confidence })} />, { wrapper: ThemeProvider });
    expect(container.querySelector(".pedal-ai-card__chart")).not.toBeNull();
    expect(screen.getByText("On threshold", { selector: ".pedal-ai-card__legend-item" })).toBeInTheDocument();
    expect(screen.getByText("Off threshold", { selector: ".pedal-ai-card__legend-item" })).toBeInTheDocument();
    rerender(<PedalThresholds {...baseProps({ confidence: null })} />);
    expect(container.querySelector(".pedal-ai-card__chart")).toBeNull();
    expect(container.querySelector(".pedal-ai-card__legend")).toBeNull();
    vi.restoreAllMocks();
  });

  it("has no threshold number fields or step buttons any more", () => {
    render(<PedalThresholds {...baseProps()} />);
    expect(screen.queryByLabelText(/On threshold/)).not.toBeInTheDocument();
    expect(screen.queryByTitle("On threshold +0.005")).not.toBeInTheDocument();
  });
});

const EDIT_WIDTH = 200;
const EDIT_HEIGHT = 100;
const EDIT_HIT_RADIUS = 16;
const EDIT_FPS = 10;
const EDIT_FRAMES = 100;
const EDIT_ON_VALUE = 0.6;

describe("PedalThresholds curve editor", () => {
  const confidence = { values: [0, 0.5, 0.8], fps: 50 };

  beforeEach(() => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("offers the Edit curve button only when there is a chart to edit", () => {
    const { rerender } = render(<PedalThresholds {...baseProps({ confidence })} />, { wrapper: ThemeProvider });
    expect(screen.getByRole("button", { name: "Edit curve" })).toBeInTheDocument();
    rerender(<PedalThresholds {...baseProps({ confidence: null })} />);
    expect(screen.queryByRole("button", { name: "Edit curve" })).not.toBeInTheDocument();
    rerender(<PedalThresholds {...baseProps({ hasThresholds: false, confidence })} />);
    expect(screen.queryByRole("button", { name: "Edit curve" })).not.toBeInTheDocument();
  });

  it("opens the editor window from that button and closes it again", () => {
    render(<PedalThresholds {...baseProps({ confidence })} />, { wrapper: ThemeProvider });
    expect(screen.queryByText("Edit threshold curves")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Edit curve" }));
    expect(screen.getByText("Edit threshold curves")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByText("Edit threshold curves")).not.toBeInTheDocument();
  });

  it("closes the editor when the chart goes away and does not bring it back with the next chart", () => {
    const { rerender } = render(<PedalThresholds {...baseProps({ confidence })} />, { wrapper: ThemeProvider });
    fireEvent.click(screen.getByRole("button", { name: "Edit curve" }));
    rerender(<PedalThresholds {...baseProps({ confidence: null })} />);
    expect(screen.queryByText("Edit threshold curves")).not.toBeInTheDocument();
    rerender(<PedalThresholds {...baseProps({ confidence })} />);
    expect(screen.queryByText("Edit threshold curves")).not.toBeInTheDocument();
  });

  it("keeps the chart in the card as a plain picture that leaves the wheel to the page", () => {
    const { container } = render(<PedalThresholds {...baseProps({ confidence })} />, { wrapper: ThemeProvider });
    const event = new WheelEvent("wheel", { deltaY: -1000, cancelable: true, bubbles: true });
    act(() => {
      (container.querySelector(".pedal-ai-card__chart") as HTMLCanvasElement).dispatchEvent(event);
    });
    expect(event.defaultPrevented).toBe(false);
  });

  it("passes curve edits made in the window on to onCurvesChange", () => {
    const onCurvesChange = vi.fn();
    const longConfidence = { values: new Array(EDIT_FRAMES).fill(0.1), fps: EDIT_FPS };
    vi.spyOn(HTMLCanvasElement.prototype, "clientWidth", "get").mockReturnValue(EDIT_WIDTH);
    vi.spyOn(HTMLCanvasElement.prototype, "clientHeight", "get").mockReturnValue(EDIT_HEIGHT);
    document.documentElement.style.setProperty("--pedal-node-hit-radius", `${EDIT_HIT_RADIUS}px`);
    render(<PedalThresholds {...baseProps({ confidence: longConfidence, onCurvesChange })} />, { wrapper: ThemeProvider });
    fireEvent.click(screen.getByRole("button", { name: "Edit curve" }));
    const canvases = document.querySelectorAll(".pedal-ai-card__chart");
    fireEvent.doubleClick(canvases[canvases.length - 1], {
      clientX: EDIT_WIDTH / 2,
      clientY: EDIT_HEIGHT - EDIT_ON_VALUE * EDIT_HEIGHT,
    });
    expect(onCurvesChange).toHaveBeenCalledTimes(1);
  });
});

describe("PedalThresholds generate button", () => {
  it("puts Edit curve to the left of Regenerate in the same row once generated, and not before", () => {
    const confidence = { values: [0, 0.5, 0.8], fps: 50 };
    const { rerender } = render(<PedalThresholds {...baseProps({ hasThresholds: false, confidence })} />, { wrapper: ThemeProvider });
    expect(screen.queryByRole("button", { name: "Edit curve" })).not.toBeInTheDocument();
    rerender(<PedalThresholds {...baseProps({ confidence })} />);
    const edit = screen.getByRole("button", { name: "Edit curve" });
    const regenerate = screen.getByRole("button", { name: /Regenerate/ });
    expect(edit.className).toContain("btn--accent");
    expect(regenerate.className).not.toContain("btn--accent");
    expect(edit.textContent).toBe("Edit curve");
    expect(edit.parentElement).toBe(regenerate.parentElement);
    expect(edit.parentElement?.className).toContain("pedal-thresholds__generate");
    expect(edit.nextElementSibling).toBe(regenerate);
    expect(document.querySelector(".pedal-section__head")?.contains(edit)).toBe(false);
  });

  it("stands alone on its own row as a plain full width pill button, before and after generating", () => {
    for (const [hasThresholds, name] of [[false, "Generate pedal events"], [true, "Regenerate"]] as const) {
      const { unmount } = render(<PedalThresholds {...baseProps({ hasThresholds })} />);
      const button = screen.getByRole("button", { name: new RegExp(name) });
      expect(button.className).toContain("pedal-generate");
      expect(button.className).not.toContain("btn--tile");
      expect(button.parentElement?.className).toContain("pedal-thresholds__generate");
      expect(button.parentElement?.children).toHaveLength(1);
      unmount();
    }
  });
});

describe("PedalThresholds is a flat section", () => {
  it("has a plain heading and no card, accordion, summary, info icon or reset button, before and after generating", () => {
    for (const hasThresholds of [false, true]) {
      const { container, unmount } = render(<PedalThresholds {...baseProps({ hasThresholds })} />);
      expect(container.querySelector(".card")).toBeNull();
      expect(container.querySelector(".card__toggle, .card__summary, .card__title-row")).toBeNull();
      expect(container.querySelector(".info-tip")).toBeNull();
      expect(screen.queryByRole("button", { name: /^PEDAL AI THRESHOLDS/ })).toBeNull();
      expect(screen.queryByTitle("Reset")).toBeNull();
      expect(screen.getByText("PEDAL AI THRESHOLDS").closest(".pedal-section__title")).not.toBeNull();
      unmount();
    }
  });

  it("shows Generate pedal events as a plain button before generating and Regenerate after", () => {
    const { rerender } = render(<PedalThresholds {...baseProps({ hasThresholds: false })} />);
    expect(screen.getByRole("button", { name: "Generate pedal events" })).toBeInTheDocument();
    rerender(<PedalThresholds {...baseProps()} />);
    expect(screen.getByRole("button", { name: /Regenerate/ })).toBeInTheDocument();
  });

  it("shows the warning in the section but no numbers from the stats", () => {
    const stats: PedalAiStats = { avgDur: 2, minDur: 1, maxDur: 20, pressesPerMin: 10 };
    render(<PedalThresholds {...baseProps({ stats })} />);
    expect(screen.getByText(/Pedal holds too long or too sparse/)).toBeInTheDocument();
    expect(screen.queryByText(/Avg hold|Min hold|Max hold|Presses\/min/)).not.toBeInTheDocument();
    expect(document.querySelector(".pedal-ai-card__stats")).toBeNull();
  });
});

describe("PedalThresholds says why Generate is disabled", () => {
  const NO_SONG = "Load a song first.";

  function hint(): HTMLElement | null {
    return document.querySelector(".pedal-thresholds__hint");
  }

  it("asks for a song first when nothing is compiled yet, on the button title and under it", () => {
    render(<PedalThresholds {...baseProps({ hasThresholds: false, generateEnabled: false })} />);
    expect(screen.getByRole("button", { name: "Generate pedal events" })).toHaveAttribute("title", NO_SONG);
    expect(hint()?.textContent).toBe(NO_SONG);
  });

  it("shows no hint and no title while the button can be used", () => {
    render(<PedalThresholds {...baseProps({ hasThresholds: false })} />);
    expect(hint()).toBeNull();
    expect(screen.getByRole("button", { name: "Generate pedal events" })).not.toHaveAttribute("title");
  });

  it("keeps the generate button alone on its row before generating, with the hint outside that row", () => {
    render(<PedalThresholds {...baseProps({ hasThresholds: false, generateEnabled: false })} />);
    const row = document.querySelector(".pedal-thresholds__generate") as HTMLElement;
    expect(row.children).toHaveLength(1);
    expect(row.contains(hint())).toBe(false);
  });
});
