import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { PlayFromMenu } from "./PlayFromMenu";

const CHOICES = [
  { path: "C:\\saves\\one.json", name: "One" },
  { path: "C:\\saves\\two.json", name: "Two" },
];

function mount(value: string | null, choices = CHOICES) {
  const onChange = vi.fn();
  render(<PlayFromMenu choices={choices} value={value} onChange={onChange} />);
  return { onChange };
}

function trigger() {
  return screen.getByRole("button", { name: /Play from/ });
}

describe("PlayFromMenu", () => {
  it("shows the Play from label and Original MIDI on the pill when no save is chosen", () => {
    mount(null);
    expect(screen.getByText("Play from")).toBeTruthy();
    expect(trigger().textContent).toBe("Original MIDI");
  });

  it("shows the chosen save's name on the pill", () => {
    mount("C:\\saves\\two.json");
    expect(trigger().textContent).toBe("Two");
  });

  it("falls back to Original MIDI when the chosen save is not in the list", () => {
    mount("C:\\saves\\gone.json");
    expect(trigger().textContent).toBe("Original MIDI");
  });

  it("is closed at first and opens a list of Original MIDI then every save", () => {
    mount(null);
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(trigger().getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(trigger());
    expect(trigger().getAttribute("aria-expanded")).toBe("true");
    const options = within(screen.getByRole("listbox")).getAllByRole("option");
    expect(options.map((o) => o.textContent)).toEqual(["Original MIDI", "One", "Two"]);
  });

  it("marks the current choice as selected", () => {
    mount("C:\\saves\\one.json");
    fireEvent.click(trigger());
    const selected = screen.getAllByRole("option").filter((o) => o.getAttribute("aria-selected") === "true");
    expect(selected.map((o) => o.textContent)).toEqual(["One"]);
  });

  it("marks Original MIDI as selected when nothing is chosen", () => {
    mount(null);
    fireEvent.click(trigger());
    const selected = screen.getAllByRole("option").filter((o) => o.getAttribute("aria-selected") === "true");
    expect(selected.map((o) => o.textContent)).toEqual(["Original MIDI"]);
  });

  it("chooses a save and closes", () => {
    const { onChange } = mount(null);
    fireEvent.click(trigger());
    fireEvent.click(screen.getByRole("option", { name: "Two" }));
    expect(onChange).toHaveBeenCalledWith("C:\\saves\\two.json");
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("chooses the original MIDI with null", () => {
    const { onChange } = mount("C:\\saves\\one.json");
    fireEvent.click(trigger());
    fireEvent.click(screen.getByRole("option", { name: "Original MIDI" }));
    expect(onChange).toHaveBeenCalledWith(null);
  });

  it("offers only Original MIDI when the song has no saves", () => {
    mount(null, []);
    fireEvent.click(trigger());
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(["Original MIDI"]);
  });

  it("closes from the pill, from Escape and from a click outside, without choosing", () => {
    const { onChange } = mount(null);
    fireEvent.click(trigger());
    fireEvent.click(trigger());
    expect(screen.queryByRole("listbox")).toBeNull();
    fireEvent.click(trigger());
    fireEvent.keyDown(screen.getByRole("listbox"), { key: "Escape" });
    expect(screen.queryByRole("listbox")).toBeNull();
    fireEvent.click(trigger());
    fireEvent.mouseDown(document.body);
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(onChange).not.toHaveBeenCalled();
  });

  it("keeps the list open when the click lands inside it", () => {
    mount(null);
    fireEvent.click(trigger());
    fireEvent.mouseDown(screen.getByRole("listbox"));
    expect(screen.getByRole("listbox")).toBeTruthy();
  });

  it("moves between the options with the arrow keys from the pill", () => {
    mount(null);
    fireEvent.click(trigger());
    const options = screen.getAllByRole("option");
    fireEvent.keyDown(screen.getByRole("listbox"), { key: "ArrowDown" });
    expect(document.activeElement).toBe(options[1]);
    fireEvent.keyDown(screen.getByRole("listbox"), { key: "ArrowDown" });
    expect(document.activeElement).toBe(options[2]);
    fireEvent.keyDown(screen.getByRole("listbox"), { key: "ArrowDown" });
    expect(document.activeElement).toBe(options[2]);
    fireEvent.keyDown(screen.getByRole("listbox"), { key: "ArrowUp" });
    expect(document.activeElement).toBe(options[1]);
    fireEvent.keyDown(screen.getByRole("listbox"), { key: "ArrowUp" });
    fireEvent.keyDown(screen.getByRole("listbox"), { key: "ArrowUp" });
    expect(document.activeElement).toBe(options[0]);
  });
});
