import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SongImageFailedDialog } from "./SongImageFailedDialog";

const REASON = "Could not change the song image: That file is not a supported image.";

describe("SongImageFailedDialog", () => {
  it("shows the reason it was given, unchanged", () => {
    render(<SongImageFailedDialog message={REASON} onDismiss={vi.fn()} />);
    expect(screen.getByText("Song image", { selector: ".modal__title" })).toBeTruthy();
    expect(screen.getByText(REASON)).toBeTruthy();
  });

  it("dismisses with OK", () => {
    const onDismiss = vi.fn();
    render(<SongImageFailedDialog message={REASON} onDismiss={onDismiss} />);
    fireEvent.click(screen.getByText("OK"));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it("dismisses with the close button too", () => {
    const onDismiss = vi.fn();
    render(<SongImageFailedDialog message={REASON} onDismiss={onDismiss} />);
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});
