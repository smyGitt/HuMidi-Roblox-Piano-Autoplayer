import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DEFAULT_CONFIG } from "./types";
import { PedalOptions } from "./PedalOptions";

const SPACEBAR_LABEL = "Release Spacebar at Start";
const MIDI_PEDAL_LABEL = "Use MIDI Pedal";
const BEFORE_HUMANIZE_LABEL = "Generate Pedal Events Before Humanizing";

function renderCard(overrides: Partial<typeof DEFAULT_CONFIG> = {}, midiPedalAvailable = false, disabled = false) {
  const onChange = vi.fn();
  render(
    <PedalOptions
      config={{ ...DEFAULT_CONFIG, ...overrides }}
      onChange={onChange}
      midiPedalAvailable={midiPedalAvailable}
      disabled={disabled}
    />,
  );
  return { onChange };
}

describe("PedalOptions has no pedal style dropdown", () => {
  it("leaves choosing the style to the tiles above it", () => {
    renderCard();
    expect(screen.queryByText("Pedal Style")).toBeNull();
    expect(document.querySelector("select")).toBeNull();
    expect(document.querySelector(".info-tip")).toBeNull();
  });
});

describe("PedalOptions generate before humanizing toggle", () => {
  it("shows the setting and changes only that setting", () => {
    const { onChange } = renderCard({ pedal_before_humanize: true });
    const toggle = screen.getByRole("switch", { name: BEFORE_HUMANIZE_LABEL });
    expect(toggle).toHaveAttribute("aria-checked", "true");
    fireEvent.click(toggle);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith({ pedal_before_humanize: false });
  });
});

describe("PedalOptions release spacebar toggle", () => {
  it("is off with the default config", () => {
    renderCard();
    expect(screen.getByRole("switch", { name: SPACEBAR_LABEL })).toHaveAttribute("aria-checked", "false");
  });

  it("shows on when the setting is on", () => {
    renderCard({ release_pedal_on_start: true });
    expect(screen.getByRole("switch", { name: SPACEBAR_LABEL })).toHaveAttribute("aria-checked", "true");
  });

  it("turns the setting on when clicked and changes nothing else", () => {
    const { onChange } = renderCard();
    fireEvent.click(screen.getByRole("switch", { name: SPACEBAR_LABEL }));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith({ release_pedal_on_start: true });
  });
});

describe("PedalOptions MIDI pedal toggle", () => {
  it("is hidden while no MIDI pedal is available", () => {
    renderCard({}, false);
    expect(screen.queryByRole("switch", { name: MIDI_PEDAL_LABEL })).toBeNull();
  });

  it("changes only the MIDI pedal setting when one is available", () => {
    const { onChange } = renderCard({}, true);
    fireEvent.click(screen.getByRole("switch", { name: MIDI_PEDAL_LABEL }));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith({ use_midi_pedal: !DEFAULT_CONFIG.use_midi_pedal });
  });
});

describe("PedalOptions has no transpose", () => {
  it("leaves Transpose to the Performance card", () => {
    renderCard();
    expect(screen.queryByText("Transpose")).toBeNull();
  });
});

describe("PedalOptions is a flat section", () => {
  it("has a plain PEDAL heading and no card, accordion, summary, info icon or reset button", () => {
    renderCard();
    const container = document.body;
    expect(container.querySelector(".card")).toBeNull();
    expect(container.querySelector(".card__toggle, .card__summary, .card__title-row")).toBeNull();
    expect(container.querySelector(".info-tip, select")).toBeNull();
    expect(screen.queryByTitle("Reset")).toBeNull();
    expect(screen.getByText("PEDAL").closest(".pedal-section__title")).not.toBeNull();
    expect(screen.getByRole("switch", { name: BEFORE_HUMANIZE_LABEL })).toBeTruthy();
  });
});

describe("PedalOptions disabled", () => {
  it("disables every switch, the MIDI pedal one included, but keeps them shown", () => {
    renderCard({}, true, true);
    for (const name of [BEFORE_HUMANIZE_LABEL, SPACEBAR_LABEL, MIDI_PEDAL_LABEL]) {
      expect(screen.getByRole("switch", { name })).toBeDisabled();
    }
  });

  it("changes nothing when a disabled switch is clicked", () => {
    const { onChange } = renderCard({}, false, true);
    fireEvent.click(screen.getByRole("switch", { name: SPACEBAR_LABEL }));
    expect(onChange).not.toHaveBeenCalled();
  });

  it("leaves the switches enabled by default", () => {
    renderCard({}, true);
    for (const name of [BEFORE_HUMANIZE_LABEL, SPACEBAR_LABEL, MIDI_PEDAL_LABEL]) {
      expect(screen.getByRole("switch", { name })).not.toBeDisabled();
    }
  });
});
