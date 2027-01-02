import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { HumanizePresetDialog } from "./HumanizePresetDialog";
import { presetSettings, type UserPreset } from "../pages/playback/humanizePresets";

const MINE: UserPreset = { name: "Mine", settings: presetSettings("Average") };

function renderDialog(userPresets: UserPreset[] = []) {
  const onCancel = vi.fn();
  const onSave = vi.fn();
  render(<HumanizePresetDialog userPresets={userPresets} onCancel={onCancel} onSave={onSave} />);
  const input = screen.getByRole("textbox") as HTMLInputElement;
  return { onCancel, onSave, input };
}

describe("HumanizePresetDialog", () => {
  it("is titled New preset and starts empty", () => {
    const { input } = renderDialog();
    expect(screen.getByText("New preset")).toBeTruthy();
    expect(input.value).toBe("");
  });

  it("saves the typed name", () => {
    const { onSave, input } = renderDialog();
    fireEvent.change(input, { target: { value: "Loose" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(onSave).toHaveBeenCalledWith("Loose");
  });

  it("saves with Enter", () => {
    const { onSave, input } = renderDialog();
    fireEvent.change(input, { target: { value: "Loose" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onSave).toHaveBeenCalledWith("Loose");
  });

  it("shows why an empty name is refused and does not save", () => {
    const { onSave } = renderDialog();
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(screen.getByText("Enter a name.")).toBeTruthy();
    expect(onSave).not.toHaveBeenCalled();
  });

  it("shows why a taken name is refused and does not save", () => {
    const { onSave, input } = renderDialog([MINE]);
    fireEvent.change(input, { target: { value: "mine" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(screen.getByText("That name is already used.")).toBeTruthy();
    expect(onSave).not.toHaveBeenCalled();
  });

  it("clears the error once the name is edited", () => {
    const { input } = renderDialog();
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    fireEvent.change(input, { target: { value: "L" } });
    expect(screen.queryByText("Enter a name.")).toBeNull();
  });

  it("cancels without saving", () => {
    const { onCancel, onSave } = renderDialog();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onSave).not.toHaveBeenCalled();
  });
});
