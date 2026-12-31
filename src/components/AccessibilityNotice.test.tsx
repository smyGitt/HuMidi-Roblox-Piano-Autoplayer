import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AccessibilityNotice } from "./AccessibilityNotice";

const tauriMocks = vi.hoisted(() => ({
  openAccessibilitySettings: vi.fn(),
}));

vi.mock("../lib/tauri", () => tauriMocks);

beforeEach(() => {
  tauriMocks.openAccessibilitySettings.mockReset().mockResolvedValue(undefined);
});

describe("AccessibilityNotice", () => {
  it("says Accessibility permission is needed for playback and includes the remove and re-add tip", () => {
    render(<AccessibilityNotice onDismiss={vi.fn()} />);
    expect(screen.getByRole("status").textContent).toContain("HuMidi needs Accessibility permission");
    expect(screen.getByRole("status").textContent).toContain("remove it with the - button, add it again with the + button");
  });

  it("opens the Accessibility settings pane", () => {
    render(<AccessibilityNotice onDismiss={vi.fn()} />);
    fireEvent.click(screen.getByText("Open System Settings"));
    expect(tauriMocks.openAccessibilitySettings).toHaveBeenCalledTimes(1);
  });

  it("stays put when opening the settings fails", async () => {
    tauriMocks.openAccessibilitySettings.mockRejectedValue("open failed");
    const onDismiss = vi.fn();
    render(<AccessibilityNotice onDismiss={onDismiss} />);
    fireEvent.click(screen.getByText("Open System Settings"));
    await waitFor(() => expect(tauriMocks.openAccessibilitySettings).toHaveBeenCalled());
    expect(onDismiss).not.toHaveBeenCalled();
    expect(screen.getByRole("status")).toBeTruthy();
  });

  it("dismisses with Dismiss", () => {
    const onDismiss = vi.fn();
    render(<AccessibilityNotice onDismiss={onDismiss} />);
    fireEvent.click(screen.getByText("Dismiss"));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});
