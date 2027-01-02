import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { OptionsCard } from "./OptionsCard";
import { DEFAULT_CONFIG } from "./types";

function renderCard() {
  const onChange = vi.fn();
  render(<OptionsCard config={DEFAULT_CONFIG} onChange={onChange} />);
  return onChange;
}

describe("OptionsCard", () => {
  it("keeps the 88-key, countdown and debug toggles", () => {
    renderCard();
    for (const name of ["88-Key Layout", "Countdown", "Debug Output"]) {
      expect(screen.getByRole("switch", { name })).toBeTruthy();
    }
  });

  it("no longer holds the release spacebar toggle, which moved to the Pedal drawer", () => {
    renderCard();
    expect(screen.queryByRole("switch", { name: "Release Spacebar at Start" })).toBeNull();
  });

  it("changes only the setting that was clicked", () => {
    const onChange = renderCard();
    fireEvent.click(screen.getByRole("switch", { name: "Debug Output" }));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith({ debug_mode: !DEFAULT_CONFIG.debug_mode });
  });
});
