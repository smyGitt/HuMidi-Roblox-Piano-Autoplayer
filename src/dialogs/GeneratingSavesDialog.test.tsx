import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { GeneratingSavesDialog } from "./GeneratingSavesDialog";

describe("GeneratingSavesDialog", () => {
  it("shows the progress text", () => {
    render(<GeneratingSavesDialog progress="Generating saves 2 of 5: Alpha" onCancel={vi.fn()} />);
    expect(screen.getByText("Generating saves 2 of 5: Alpha")).toBeTruthy();
  });

  it("Cancel asks to stop after the current song", () => {
    const onCancel = vi.fn();
    render(<GeneratingSavesDialog progress="x" onCancel={onCancel} />);
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});
