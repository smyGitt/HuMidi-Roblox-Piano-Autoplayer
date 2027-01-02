import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { FolderInfoDialog } from "./FolderInfoDialog";

const MIDI = "C:\\midi\\Etude.mid";

function dialog(overrides: Partial<Parameters<typeof FolderInfoDialog>[0]> = {}) {
  const props = {
    songId: "song-1",
    name: "Etude",
    midiPath: MIDI as string | null,
    thumbnail: null as string | null,
    saveCount: 2,
    lastUsed: "3:15 PM" as string | null,
    onClose: vi.fn(),
    ...overrides,
  };
  const view = render(<FolderInfoDialog {...props} />);
  return { ...view, ...props };
}

function value(label: string): string {
  const row = screen.getByText(label).closest(".folder-info__row") as HTMLElement;
  return (row.querySelector(".folder-info__value") as HTMLElement).textContent ?? "";
}

describe("FolderInfoDialog", () => {
  it("is titled Folder info", () => {
    dialog();
    expect(document.querySelector(".modal__title")?.textContent).toBe("Folder info");
  });

  it("shows the folder name, MIDI file name and MIDI location", () => {
    dialog();
    expect(value("Name")).toBe("Etude");
    expect(value("MIDI file")).toBe("Etude.mid");
    expect(value("MIDI location")).toBe(MIDI);
  });

  it("shows the folder id", () => {
    dialog();
    expect(value("Folder ID")).toBe("song-1");
  });

  it("says there is no MIDI when the folder has none", () => {
    dialog({ midiPath: null });
    expect(value("MIDI file")).toBe("None");
    expect(value("MIDI location")).toBe("None");
  });

  it("shows how many saves the folder has, singular and plural", () => {
    const many = dialog({ saveCount: 2 });
    expect(value("Saves")).toBe("2 saves");
    many.unmount();
    const one = dialog({ saveCount: 1 });
    expect(value("Saves")).toBe("1 save");
    one.unmount();
    dialog({ saveCount: 0 });
    expect(value("Saves")).toBe("0 saves");
  });

  it("shows when the folder was last used, or Never", () => {
    const used = dialog();
    expect(value("Last used")).toBe("3:15 PM");
    used.unmount();
    dialog({ lastUsed: null });
    expect(value("Last used")).toBe("Never");
  });

  it("shows the thumbnail, or a placeholder without one", () => {
    const withImage = dialog({ thumbnail: "data:image/png;base64,AAA" });
    expect(withImage.container.ownerDocument.querySelector(".modal img")?.getAttribute("src")).toBe(
      "data:image/png;base64,AAA",
    );
    withImage.unmount();
    dialog();
    expect(document.querySelector(".modal img")).toBeNull();
    expect(document.querySelector(".folder-info__placeholder")).not.toBeNull();
  });

  it("has no editing controls and no list of saves", () => {
    dialog();
    const modal = within(document.querySelector(".modal") as HTMLElement);
    expect(modal.queryByRole("textbox")).toBeNull();
    expect(modal.getAllByRole("button").map((b) => b.textContent)).toEqual(["Close"]);
  });

  it("Close closes the dialog", () => {
    const { onClose } = dialog();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("clicking outside the dialog closes it", () => {
    const { onClose } = dialog();
    fireEvent.click(document.querySelector(".modal-overlay")!);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
