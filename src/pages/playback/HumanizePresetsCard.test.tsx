import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { HumanizePresetsCard } from "./HumanizePresetsCard";
import { presetSettings, type UserPreset } from "./humanizePresets";

const MINE: UserPreset = { name: "Mine", settings: presetSettings("Average") };

function renderCard(active: string, userPresets: UserPreset[] = []) {
  const handlers = { onSelect: vi.fn(), onCreate: vi.fn(), onRemove: vi.fn() };
  render(<HumanizePresetsCard active={active} userPresets={userPresets} {...handlers} />);
  return handlers;
}

describe("HumanizePresetsCard", () => {
  it("shows the four presets, then Custom, in a row", () => {
    renderCard("Off");
    const names = screen.getAllByRole("button", { pressed: undefined }).map((b) => b.textContent);
    expect(names.slice(0, 4)).toEqual(["Off", "Noob", "Average", "Pro"]);
    expect(names).toContain("Custom");
  });

  it("puts the user presets between Pro and Custom", () => {
    renderCard("Off", [MINE]);
    const names = screen.getAllByRole("button").map((b) => b.textContent);
    expect(names.indexOf("Mine")).toBeGreaterThan(names.indexOf("Pro"));
    expect(names.indexOf("Mine")).toBeLessThan(names.indexOf("Custom"));
  });

  it("marks only the active preset as pressed", () => {
    renderCard("Average", [MINE]);
    const pressed = screen.getAllByRole("button", { pressed: true }).map((b) => b.textContent);
    expect(pressed).toEqual(["Average"]);
  });

  it("marks a user preset as pressed when it is the active one", () => {
    renderCard("Mine", [MINE]);
    expect(screen.getByRole("button", { name: "Mine", pressed: true })).toBeTruthy();
  });

  it("selecting a preset reports its name", () => {
    const { onSelect } = renderCard("Off", [MINE]);
    fireEvent.click(screen.getByRole("button", { name: "Pro" }));
    fireEvent.click(screen.getByRole("button", { name: "Mine" }));
    expect(onSelect.mock.calls).toEqual([["Pro"], ["Mine"]]);
  });

  it("Custom can be pressed only while it is the active state", () => {
    const { onSelect } = renderCard("Pro");
    const custom = screen.getByRole("button", { name: "Custom" }) as HTMLButtonElement;
    expect(custom.disabled).toBe(true);
    fireEvent.click(custom);
    expect(onSelect).not.toHaveBeenCalled();
  });

  it("Custom is pressed when no preset matches", () => {
    renderCard("Custom");
    const custom = screen.getByRole("button", { name: "Custom", pressed: true }) as HTMLButtonElement;
    expect(custom.disabled).toBe(false);
  });

  it("the New preset button asks to create one", () => {
    const { onCreate } = renderCard("Custom");
    fireEvent.click(screen.getByRole("button", { name: "New preset" }));
    expect(onCreate).toHaveBeenCalledTimes(1);
  });

  it("only user presets can be deleted", () => {
    const { onRemove } = renderCard("Off", [MINE]);
    expect(screen.queryByRole("button", { name: "Delete Pro" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Delete Custom" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Delete Mine" }));
    expect(onRemove).toHaveBeenCalledWith("Mine");
  });

  it("deleting does not also select the preset", () => {
    const { onSelect } = renderCard("Off", [MINE]);
    fireEvent.click(screen.getByRole("button", { name: "Delete Mine" }));
    expect(onSelect).not.toHaveBeenCalled();
  });
});
