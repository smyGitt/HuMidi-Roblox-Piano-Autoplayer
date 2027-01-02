import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { TempoCard } from "./TempoCard";

function renderCard(props: Partial<Parameters<typeof TempoCard>[0]> = {}) {
  const onTempoChange = vi.fn();
  render(<TempoCard tempo={100} originalBpm={120} sheetBpm={0} onTempoChange={onTempoChange} {...props} />);
  return onTempoChange;
}

function field(label: string): HTMLInputElement {
  return screen.getByLabelText(label) as HTMLInputElement;
}

function typeNew(value: string) {
  fireEvent.change(field("New BPM"), { target: { value } });
}

describe("TempoCard layout", () => {
  it("is a flat TEMPO section with three BPM rows in order and no slider, card or accordion", () => {
    renderCard();
    const section = document.querySelector("section.pedal-section") as HTMLElement;
    expect(section.querySelector(".pedal-section__title")?.textContent).toBe("TEMPO");
    expect(section.querySelector(".card")).toBeNull();
    expect(section.querySelector("button[aria-expanded]")).toBeNull();
    expect(section.querySelector("input[type='range']")).toBeNull();
    const rows = [...section.querySelectorAll(".control-row")] as HTMLElement[];
    expect(rows.map((r) => r.textContent)).toEqual(["Original BPM", "Current BPM", "New BPM"]);
    expect(rows.map((r) => r.querySelectorAll("input").length)).toEqual([1, 1, 1]);
  });
});

describe("TempoCard original and current BPM", () => {
  it("shows the MIDI tempo as a read-only, enabled original BPM", () => {
    renderCard({ originalBpm: 98.54 });
    expect(field("Original BPM").value).toBe("98.5");
    expect(field("Original BPM").readOnly).toBe(true);
    expect(field("Original BPM").disabled).toBe(false);
  });

  it("shows the current BPM as the original scaled by the applied tempo", () => {
    renderCard({ tempo: 150 });
    expect(field("Current BPM").value).toBe("180");
    expect(field("Current BPM").readOnly).toBe(true);
  });

  it("writes a whole BPM without a trailing .0", () => {
    renderCard();
    expect(field("Original BPM").value).toBe("120");
    expect(field("Current BPM").value).toBe("120");
  });

  it("disables and empties the original BPM for a text imported song but keeps current and new working off the sheet BPM", () => {
    renderCard({ originalBpm: 0, sheetBpm: 100, tempo: 150 });
    expect(field("Original BPM").disabled).toBe(true);
    expect(field("Original BPM").value).toBe("");
    expect(field("Original BPM").placeholder).toBe("--");
    expect(field("Current BPM").value).toBe("150");
    expect(field("Current BPM").disabled).toBe(false);
    expect(field("New BPM").disabled).toBe(false);
  });

  it("disables all three fields when no song is loaded", () => {
    renderCard({ originalBpm: 0, sheetBpm: 0 });
    expect(field("Original BPM").disabled).toBe(true);
    expect(field("Current BPM").disabled).toBe(true);
    expect(field("New BPM").disabled).toBe(true);
  });
});

describe("TempoCard new BPM", () => {
  it("starts empty with the current BPM as placeholder", () => {
    renderCard({ tempo: 150 });
    expect(field("New BPM").value).toBe("");
    expect(field("New BPM").placeholder).toBe("180");
  });

  it("turns a typed BPM into a tempo percent on Enter", () => {
    const onTempoChange = renderCard();
    typeNew("240");
    expect(onTempoChange).not.toHaveBeenCalled();
    fireEvent.keyDown(field("New BPM"), { key: "Enter" });
    expect(onTempoChange).toHaveBeenCalledWith(200);
  });

  it("applies on blur too", () => {
    const onTempoChange = renderCard();
    typeNew("60");
    fireEvent.blur(field("New BPM"));
    expect(onTempoChange).toHaveBeenCalledWith(50);
  });

  it("works off the sheet BPM for a text imported song", () => {
    const onTempoChange = renderCard({ originalBpm: 0, sheetBpm: 100 });
    typeNew("250");
    fireEvent.keyDown(field("New BPM"), { key: "Enter" });
    expect(onTempoChange).toHaveBeenCalledWith(250);
  });

  it("clears the field after applying so the placeholder shows the new current BPM", () => {
    renderCard();
    typeNew("240");
    fireEvent.keyDown(field("New BPM"), { key: "Enter" });
    expect(field("New BPM").value).toBe("");
  });

  it("accepts the exact edges of the old 10% to 500% range", () => {
    const onTempoChange = renderCard();
    typeNew("12");
    fireEvent.blur(field("New BPM"));
    typeNew("600");
    fireEvent.blur(field("New BPM"));
    expect(onTempoChange).toHaveBeenNthCalledWith(1, 10);
    expect(onTempoChange).toHaveBeenNthCalledWith(2, 500);
  });

  it("rejects a BPM above the range without applying or clamping and marks it invalid", () => {
    const onTempoChange = renderCard();
    typeNew("1000");
    fireEvent.keyDown(field("New BPM"), { key: "Enter" });
    expect(onTempoChange).not.toHaveBeenCalled();
    expect(field("New BPM").getAttribute("aria-invalid")).toBe("true");
    expect(field("New BPM").value).toBe("1000");
  });

  it("rejects a BPM below the range", () => {
    const onTempoChange = renderCard();
    typeNew("1");
    fireEvent.blur(field("New BPM"));
    expect(onTempoChange).not.toHaveBeenCalled();
    expect(field("New BPM").getAttribute("aria-invalid")).toBe("true");
  });

  it("rejects zero, negative and non numbers", () => {
    const onTempoChange = renderCard();
    for (const bad of ["0", "-5", "abc"]) {
      typeNew(bad);
      fireEvent.blur(field("New BPM"));
    }
    expect(onTempoChange).not.toHaveBeenCalled();
  });

  it("does nothing on blur or Enter with an empty field and is not marked invalid", () => {
    const onTempoChange = renderCard();
    fireEvent.keyDown(field("New BPM"), { key: "Enter" });
    fireEvent.blur(field("New BPM"));
    expect(onTempoChange).not.toHaveBeenCalled();
    expect(field("New BPM").getAttribute("aria-invalid")).toBe("false");
  });

  it("clears the invalid mark once a valid number is typed", () => {
    renderCard();
    typeNew("1000");
    fireEvent.blur(field("New BPM"));
    typeNew("240");
    expect(field("New BPM").getAttribute("aria-invalid")).toBe("false");
  });

  it("drops an invalid draft on Escape", () => {
    renderCard();
    typeNew("1000");
    fireEvent.keyDown(field("New BPM"), { key: "Escape" });
    expect(field("New BPM").value).toBe("");
    expect(field("New BPM").getAttribute("aria-invalid")).toBe("false");
  });

  it("ignores other keys", () => {
    const onTempoChange = renderCard();
    typeNew("240");
    fireEvent.keyDown(field("New BPM"), { key: "a" });
    expect(onTempoChange).not.toHaveBeenCalled();
    expect(field("New BPM").value).toBe("240");
  });

  it("never applies a BPM while no song is loaded", () => {
    const onTempoChange = renderCard({ originalBpm: 0, sheetBpm: 0 });
    typeNew("240");
    fireEvent.blur(field("New BPM"));
    expect(onTempoChange).not.toHaveBeenCalled();
  });
});
