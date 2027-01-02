import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { HumanizeSavedPresets } from "./HumanizeSavedPresets";
import { presetSettings, type UserPreset } from "./humanizePresets";

const MINE: UserPreset = { name: "Mine", settings: presetSettings("Average") };
const OTHER: UserPreset = { name: "Other", settings: presetSettings("Pro") };

function mount(active: string, userPresets: UserPreset[]) {
  const handlers = { onSelect: vi.fn(), onRemove: vi.fn(), onCreate: vi.fn(), onBack: vi.fn() };
  render(<HumanizeSavedPresets active={active} userPresets={userPresets} {...handlers} />);
  return handlers;
}

describe("HumanizeSavedPresets", () => {
  it("says there are none yet, and still offers Create new preset", () => {
    mount("Off", []);
    expect(screen.getByText("No saved presets yet.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Create new preset" })).toBeTruthy();
  });

  it("puts Back to presets and Create new preset together at the top, above the list", () => {
    mount("Off", [MINE]);
    const top = document.querySelector(".humanize-saved__top") as HTMLElement;
    expect([...top.querySelectorAll("button")].map((b) => b.textContent)).toEqual(["Back to presets", "Create new preset"]);
    expect(top.nextElementSibling?.className).toBe("humanize-saved__list");
  });

  it("lists every saved preset in order, with no empty message", () => {
    mount("Off", [MINE, OTHER]);
    expect(screen.queryByText("No saved presets yet.")).toBeNull();
    const names = [...document.querySelectorAll(".saved-preset__name")].map((el) => el.textContent);
    expect(names).toEqual(["Mine", "Other"]);
  });

  it("presses only the active preset", () => {
    mount("Other", [MINE, OTHER]);
    expect(screen.getByRole("button", { name: "Mine" }).getAttribute("aria-pressed")).toBe("false");
    expect(screen.getByRole("button", { name: "Other" }).getAttribute("aria-pressed")).toBe("true");
  });

  it("applies a preset when it is clicked", () => {
    const { onSelect } = mount("Off", [MINE, OTHER]);
    fireEvent.click(screen.getByRole("button", { name: "Other" }));
    expect(onSelect).toHaveBeenCalledWith("Other");
  });

  it("deletes a preset from its own trash button without applying it", () => {
    const { onRemove, onSelect } = mount("Off", [MINE, OTHER]);
    fireEvent.click(screen.getByRole("button", { name: "Delete Mine" }));
    expect(onRemove).toHaveBeenCalledWith("Mine");
    expect(onSelect).not.toHaveBeenCalled();
  });

  it("starts a new preset from the Create new preset button", () => {
    const { onCreate } = mount("Off", []);
    fireEvent.click(screen.getByRole("button", { name: "Create new preset" }));
    expect(onCreate).toHaveBeenCalledTimes(1);
  });

  it("goes back to the grid from the Back to presets pill", () => {
    const { onBack } = mount("Off", []);
    fireEvent.click(screen.getByRole("button", { name: "Back to presets" }));
    expect(onBack).toHaveBeenCalledTimes(1);
  });
});
