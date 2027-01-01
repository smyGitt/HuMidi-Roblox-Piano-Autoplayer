import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { HumanizeGrid } from "./HumanizeGrid";
import { HUMANIZE_TILES } from "./humanizeTiles";

function mount(active: string) {
  const onSelect = vi.fn();
  const onCustom = vi.fn();
  render(<HumanizeGrid active={active} onSelect={onSelect} onCustom={onCustom} />);
  return { onSelect, onCustom };
}

function pressed(): string[] {
  return screen
    .getAllByRole("button")
    .filter((tile) => tile.getAttribute("aria-pressed") === "true")
    .map((tile) => tile.querySelector(".humanize-grid__label")?.textContent ?? "");
}

describe("HumanizeGrid", () => {
  it("is one group of the four tiles Noob, Average, Pro, Custom, with no Off button", () => {
    mount("Off");
    const group = screen.getByRole("group", { name: "Humanization" });
    const labels = within(group)
      .getAllByRole("button")
      .map((tile) => tile.querySelector(".humanize-grid__label")?.textContent);
    expect(labels).toEqual(["Noob", "Average", "Pro", "Custom"]);
    expect(screen.queryByRole("button", { name: "Off" })).toBeNull();
  });

  it("draws the four tiles as squares and no row", () => {
    mount("Off");
    expect(document.querySelector(".humanize-grid__row")).toBeNull();
    expect(document.querySelectorAll(".humanize-grid__tile")).toHaveLength(4);
  });

  it("shows a label and a one line description on every tile", () => {
    mount("Off");
    for (const tile of HUMANIZE_TILES) {
      const button = screen.getByRole("button", { name: new RegExp(`^${tile.name}`) });
      expect(button.querySelector(".humanize-grid__label")?.textContent).toBe(tile.name);
      expect(button.querySelector(".humanize-grid__desc")?.textContent).toBe(tile.description);
      expect(tile.description.length).toBeGreaterThan(0);
    }
  });

  it("presses no tile while humanization is off", () => {
    mount("Off");
    expect(pressed()).toEqual([]);
  });

  it.each(["Noob", "Average", "Pro"])("presses only %s when it is the active preset", (name) => {
    mount(name);
    expect(pressed()).toEqual([name]);
  });

  it("presses Custom for custom settings", () => {
    mount("Custom");
    expect(pressed()).toEqual(["Custom"]);
  });

  it("presses Custom for one of the user's own presets", () => {
    mount("My preset");
    expect(pressed()).toEqual(["Custom"]);
  });

  it("selects a preset tile that is not pressed", () => {
    const { onSelect, onCustom } = mount("Average");
    fireEvent.click(screen.getByRole("button", { name: /^Noob/ }));
    expect(onSelect).toHaveBeenCalledWith("Noob");
    expect(onCustom).not.toHaveBeenCalled();
  });

  it("turns humanization off when the pressed preset tile is pressed again", () => {
    const { onSelect } = mount("Pro");
    fireEvent.click(screen.getByRole("button", { name: /^Pro/ }));
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith("Off");
  });

  it("opens the custom settings from the Custom tile without choosing a preset", () => {
    const { onSelect, onCustom } = mount("Noob");
    fireEvent.click(screen.getByRole("button", { name: /^Custom/ }));
    expect(onCustom).toHaveBeenCalledTimes(1);
    expect(onSelect).not.toHaveBeenCalled();
  });

  it("opens the custom settings from the Custom tile even when it is already pressed", () => {
    const { onCustom } = mount("Custom");
    fireEvent.click(screen.getByRole("button", { name: /^Custom/ }));
    expect(onCustom).toHaveBeenCalledTimes(1);
  });

  it("can be reached and used from the keyboard, since the tiles are buttons", () => {
    mount("Off");
    for (const tile of screen.getAllByRole("button")) expect(tile.tagName).toBe("BUTTON");
  });
});

describe("HUMANIZE_TILES", () => {
  it("lists Noob, Average, Pro and Custom, in that order", () => {
    expect(HUMANIZE_TILES.map((tile) => tile.name)).toEqual(["Noob", "Average", "Pro", "Custom"]);
  });
});
