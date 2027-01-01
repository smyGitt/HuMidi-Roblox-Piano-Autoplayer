import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DEFAULT_CONFIG } from "./types";
import { PerformanceCard } from "./PerformanceCard";

function renderCard(overrides: Partial<typeof DEFAULT_CONFIG> = {}) {
  const onChange = vi.fn();
  render(<PerformanceCard config={{ ...DEFAULT_CONFIG, ...overrides }} onChange={onChange} />);
  return { onChange };
}

describe("PerformanceCard", () => {
  it("shows the transpose and changes only the transpose", () => {
    const { onChange } = renderCard({ transpose: 3 });
    const input = screen.getByText("Transpose").closest(".control-row")!.querySelector("input") as HTMLInputElement;
    expect(input.value).toBe("3");
    fireEvent.change(input, { target: { value: "5" } });
    expect(onChange).toHaveBeenCalledWith({ transpose: 5 });
  });

  it("no longer holds any pedal setting", () => {
    renderCard();
    expect(screen.queryByText("Pedal Style")).toBeNull();
    expect(screen.queryByRole("switch", { name: "Generate Pedal Events Before Humanizing" })).toBeNull();
    expect(screen.queryByRole("switch", { name: "Use MIDI Pedal" })).toBeNull();
  });

  it("is a flat section with no reset button, accordion or card", () => {
    renderCard();
    expect(screen.queryByTitle("Reset")).toBeNull();
    expect(document.querySelector(".card")).toBeNull();
    expect(document.querySelector("button[aria-expanded]")).toBeNull();
    expect(document.querySelector(".pedal-section__title")?.textContent).toBe("PERFORMANCE");
  });
});
