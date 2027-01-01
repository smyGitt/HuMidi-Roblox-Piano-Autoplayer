import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { PedalGrid } from "./PedalGrid";
import { PEDAL_TILES } from "./pedalTiles";
import { NO_PEDAL_STYLE } from "./types";

function mount(style: string) {
  const onSelect = vi.fn();
  render(<PedalGrid style={style} onSelect={onSelect} />);
  return { onSelect };
}

function pressed(): string[] {
  return screen
    .getAllByRole("button")
    .filter((tile) => tile.getAttribute("aria-pressed") === "true")
    .map((tile) => tile.querySelector(".humanize-grid__label")?.textContent ?? "");
}

describe("PedalGrid", () => {
  it("is one group of the two tiles PedalAI and Adaptive, with no Off tile", () => {
    mount("ai");
    const group = screen.getByRole("group", { name: "Pedal" });
    const labels = within(group)
      .getAllByRole("button")
      .map((tile) => tile.querySelector(".humanize-grid__label")?.textContent);
    expect(labels).toEqual(["PedalAI", "Adaptive"]);
    expect(screen.queryByRole("button", { name: /^Off/ })).toBeNull();
  });

  it("draws both modes as two square tiles in one straight line", () => {
    mount("ai");
    expect(document.querySelector(".humanize-grid > .humanize-grid__row")).toBeNull();
    expect(document.querySelector(".humanize-grid__pair")).toBeNull();
    expect(document.querySelector(".humanize-grid-wrap")).toBeNull();
    const line = document.querySelector(".humanize-grid .humanize-grid__line") as HTMLElement;
    expect([...line.children].map((tile) => tile.classList.contains("humanize-grid__tile"))).toEqual([true, true]);
    expect([...line.children].map((tile) => tile.querySelector(".humanize-grid__label")?.textContent)).toEqual(["PedalAI", "Adaptive"]);
    expect(document.querySelectorAll(".humanize-grid__tile")).toHaveLength(2);
  });

  it("gives every tile a label and a description", () => {
    mount("ai");
    for (const name of PEDAL_TILES.map((tile) => tile.name)) {
      const button = screen.getByRole("button", { name: new RegExp(`^${name}`) });
      expect(button.querySelector(".humanize-grid__label")?.textContent).toBe(name);
      expect(button.querySelector(".humanize-grid__desc")?.textContent?.length).toBeGreaterThan(0);
    }
    for (const tile of PEDAL_TILES) {
      const button = screen.getByRole("button", { name: new RegExp(`^${tile.name}`) });
      expect(button.querySelector(".humanize-grid__desc")?.textContent).toBe(tile.description);
    }
  });

  it.each([["PedalAI", "pedalai-tile.png"], ["Adaptive", "adaptive-tile.png"]])("draws the %s tile over its picture %s, with no icon", (name, file) => {
    mount("ai");
    const tile = screen.getByRole("button", { name: new RegExp(`^${name}`) });
    expect(tile.className).toContain("humanize-grid__tile--image");
    expect(tile.querySelector(".humanize-grid__icon")).toBeNull();
    const background = tile.querySelector(".humanize-grid__bg") as HTMLElement;
    expect(background.getAttribute("aria-hidden")).toBe("true");
    expect(background.style.backgroundImage).toContain(file);
  });

  it.each([["ai", "PedalAI"], ["hybrid", "Adaptive"]])("keeps the pressed state on the image tile for %s", (style, name) => {
    mount(style);
    const tile = screen.getByRole("button", { name: new RegExp(`^${name}`) });
    expect(tile.getAttribute("aria-pressed")).toBe("true");
    expect(tile.className).toContain("btn--active");
  });

  it("presses no tile when the pedal is off", () => {
    mount(NO_PEDAL_STYLE);
    expect(pressed()).toEqual([]);
  });

  it("presses only PedalAI for the ai style", () => {
    mount("ai");
    expect(pressed()).toEqual(["PedalAI"]);
  });

  it("presses only Adaptive for the hybrid style", () => {
    mount("hybrid");
    expect(pressed()).toEqual(["Adaptive"]);
  });

  it.each(["rhythmic", "legato", "???"])("presses no tile for the deprecated or unknown style %s", (style) => {
    mount(style);
    expect(pressed()).toEqual([]);
  });

  it("selects the style of an unpressed tile", () => {
    const { onSelect } = mount("ai");
    fireEvent.click(screen.getByRole("button", { name: /^Adaptive/ }));
    expect(onSelect.mock.calls).toEqual([["hybrid"]]);
  });

  it("selects a tile again from the off state", () => {
    const { onSelect } = mount(NO_PEDAL_STYLE);
    fireEvent.click(screen.getByRole("button", { name: /^PedalAI/ }));
    fireEvent.click(screen.getByRole("button", { name: /^Adaptive/ }));
    expect(onSelect.mock.calls).toEqual([["ai"], ["hybrid"]]);
  });

  it.each([["PedalAI", "ai"], ["Adaptive", "hybrid"]])("turns the pedal off when the pressed %s tile is pressed again", (name, style) => {
    const { onSelect } = mount(style);
    fireEvent.click(screen.getByRole("button", { name: new RegExp(`^${name}`) }));
    expect(onSelect.mock.calls).toEqual([[NO_PEDAL_STYLE]]);
  });

  it("selects a tile over a deprecated style instead of turning the pedal off", () => {
    const { onSelect } = mount("rhythmic");
    fireEvent.click(screen.getByRole("button", { name: /^PedalAI/ }));
    expect(onSelect.mock.calls).toEqual([["ai"]]);
  });

  it("gives both modes their own picture", () => {
    expect(PEDAL_TILES.map((tile) => [tile.name, typeof tile.image])).toEqual([
      ["PedalAI", "string"],
      ["Adaptive", "string"],
    ]);
    expect(new Set(PEDAL_TILES.map((tile) => tile.image)).size).toBe(PEDAL_TILES.length);
  });

  it("only offers modes that PEDAL_MAPPING knows", () => {
    expect(PEDAL_TILES.map((tile) => [tile.name, tile.style])).toEqual([
      ["PedalAI", "ai"],
      ["Adaptive", "hybrid"],
    ]);
  });
});
