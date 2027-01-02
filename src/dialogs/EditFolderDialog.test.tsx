import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { EditFolderDialog } from "./EditFolderDialog";

const MIDI = "C:\\midi\\Etude.mid";
const TWO = "C:\\midi\\Two.mid";

function dialog(overrides: Partial<Parameters<typeof EditFolderDialog>[0]> = {}) {
  const props = {
    name: "Etude.mid",
    midiPath: MIDI as string | null,
    thumbnail: null as string | null,
    onChangeImage: vi.fn(),
    onRemoveImage: vi.fn(),
    onChangeMidi: vi.fn(),
    onRename: vi.fn().mockResolvedValue(null),
    onClose: vi.fn(),
    ...overrides,
  };
  const view = render(<EditFolderDialog {...props} />);
  return { ...view, ...props, props };
}

function nameInput(): HTMLInputElement {
  return screen.getByLabelText("Name") as HTMLInputElement;
}

describe("EditFolderDialog", () => {
  it("is only as tall as its content, leaving no empty space under the fields", () => {
    dialog();
    expect((document.querySelector(".modal") as HTMLElement).style.height).toBe("auto");
  });

  it("shows the current name in an editable field", () => {
    dialog();
    expect(nameInput().value).toBe("Etude.mid");
  });

  it("shows the MIDI location", () => {
    dialog();
    expect((screen.getByLabelText("MIDI location") as HTMLInputElement).value).toBe(MIDI);
  });

  it("the MIDI location is read only, since a path is picked with the file picker", () => {
    dialog();
    expect((screen.getByLabelText("MIDI location") as HTMLInputElement).readOnly).toBe(true);
  });

  it("says there is no MIDI when the folder has none", () => {
    dialog({ midiPath: null });
    const location = screen.getByLabelText("MIDI location") as HTMLInputElement;
    expect(location.value).toBe("");
    expect(location.placeholder).toBe("No MIDI chosen");
  });

  it("shows the thumbnail, or a placeholder without one", () => {
    const withImage = dialog({ thumbnail: "data:image/png;base64,AAA" });
    expect(document.querySelector(".edit-folder__image img")?.getAttribute("src")).toBe("data:image/png;base64,AAA");
    withImage.unmount();
    const without = dialog();
    expect(document.querySelector(".edit-folder__image img")).toBeNull();
    expect(document.querySelector(".edit-folder__placeholder")).not.toBeNull();
  });

  it("changing the picture is done on the thumbnail itself, with no button under it", () => {
    const { container } = dialog();
    const picture = container.ownerDocument.querySelector(".edit-folder__picture") as HTMLElement;
    const buttons = picture.querySelectorAll("button");
    expect(buttons).toHaveLength(1);
    expect(buttons[0].closest(".edit-folder__image")).not.toBeNull();
    expect(buttons[0].textContent).toBe("");
  });

  it("Change picture asks to pick a new picture", () => {
    const { onChangeImage } = dialog();
    fireEvent.click(screen.getByRole("button", { name: "Change picture" }));
    expect(onChangeImage).toHaveBeenCalledTimes(1);
  });

  it("Browse asks to pick a new MIDI file", () => {
    const { onChangeMidi } = dialog();
    fireEvent.click(screen.getByRole("button", { name: "Browse" }));
    expect(onChangeMidi).toHaveBeenCalledTimes(1);
  });

  it("Save with an edited name renames the folder and closes", async () => {
    const { onRename, onClose } = dialog();
    fireEvent.change(nameInput(), { target: { value: "Chopin" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(onRename).toHaveBeenCalledWith("Chopin");
  });

  it("Enter in the name field saves like the Save button", async () => {
    const { onRename, onClose } = dialog();
    fireEvent.change(nameInput(), { target: { value: "Chopin" } });
    fireEvent.keyDown(nameInput(), { key: "Enter" });
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(onRename).toHaveBeenCalledWith("Chopin");
  });

  it("Save with the name untouched closes without renaming", async () => {
    const { onRename, onClose } = dialog();
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(onRename).not.toHaveBeenCalled();
  });

  it("typing the same name back counts as untouched", async () => {
    const { onRename, onClose } = dialog();
    fireEvent.change(nameInput(), { target: { value: "Other" } });
    fireEvent.change(nameInput(), { target: { value: "Etude.mid" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(onRename).not.toHaveBeenCalled();
  });

  it("a refused name shows the reason, stays open and keeps what was typed", async () => {
    const onRename = vi.fn().mockResolvedValue("That name is already used.");
    const { onClose } = dialog({ onRename });
    fireEvent.change(nameInput(), { target: { value: "Taken" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("That name is already used.")).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();
    expect(nameInput().value).toBe("Taken");
  });

  it("typing again clears the refusal", async () => {
    const onRename = vi.fn().mockResolvedValue("That name is already used.");
    dialog({ onRename });
    fireEvent.change(nameInput(), { target: { value: "Taken" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByText("That name is already used.");
    fireEvent.change(nameInput(), { target: { value: "Taken 2" } });
    expect(screen.queryByText("That name is already used.")).toBeNull();
  });

  it("Cancel closes without renaming", () => {
    const { onRename, onClose } = dialog();
    fireEvent.change(nameInput(), { target: { value: "Chopin" } });
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onRename).not.toHaveBeenCalled();
  });

  it("follows a name changed elsewhere while the field is untouched", () => {
    const { rerender, props } = dialog();
    rerender(<EditFolderDialog {...props} name="Two.mid" midiPath={TWO} />);
    expect(nameInput().value).toBe("Two.mid");
    expect((screen.getByLabelText("MIDI location") as HTMLInputElement).value).toBe(TWO);
  });

  it("keeps what was typed when the MIDI is changed meanwhile, and saves it", async () => {
    const { rerender, props, onRename, onClose } = dialog();
    fireEvent.change(nameInput(), { target: { value: "Mine" } });
    rerender(<EditFolderDialog {...props} name="Two.mid" midiPath={TWO} />);
    expect(nameInput().value).toBe("Mine");
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(onRename).toHaveBeenCalledWith("Mine");
  });

  it("clicking outside the dialog closes it", () => {
    const { container, onClose } = dialog();
    fireEvent.click(container.ownerDocument.querySelector(".modal-overlay")!);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("offers Remove picture only when the folder has a picture, and it asks to remove it", () => {
    const withImage = dialog({ thumbnail: "data:image/png;base64,AAA" });
    fireEvent.click(screen.getByRole("button", { name: "Remove picture" }));
    expect(withImage.props.onRemoveImage).toHaveBeenCalledTimes(1);
    expect(withImage.props.onChangeImage).not.toHaveBeenCalled();
    withImage.unmount();
    dialog();
    expect(screen.queryByRole("button", { name: "Remove picture" })).toBeNull();
  });

  it("puts Remove picture under the picture, with a trash icon", () => {
    dialog({ thumbnail: "data:image/png;base64,AAA" });
    const button = screen.getByRole("button", { name: "Remove picture" });
    expect(button.closest(".edit-folder__picture")).not.toBeNull();
    expect(button.closest(".edit-folder__image")).toBeNull();
    expect(button.querySelector("svg")).not.toBeNull();
  });
});
