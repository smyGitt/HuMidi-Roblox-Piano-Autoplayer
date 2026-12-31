import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AccessibilityPermissionDialog } from "./AccessibilityPermissionDialog";

const tauriMocks = vi.hoisted(() => ({
  openAccessibilitySettings: vi.fn(),
  requestAccessibilityPermission: vi.fn(),
}));

vi.mock("../lib/tauri", () => tauriMocks);

beforeEach(() => {
  tauriMocks.openAccessibilitySettings.mockReset().mockResolvedValue(undefined);
  tauriMocks.requestAccessibilityPermission.mockReset().mockResolvedValue("denied");
});

describe("AccessibilityPermissionDialog", () => {
  it("explains how to enable Accessibility for the app", () => {
    render(<AccessibilityPermissionDialog onDismiss={vi.fn()} />);
    expect(screen.getByText("Accessibility permission needed")).toBeTruthy();
    expect(screen.getByText(/System Settings > Privacy & Security > Accessibility/)).toBeTruthy();
    expect(screen.getByText(/add HuMidi/)).toBeTruthy();
    expect(screen.getByText(/restart HuMidi/)).toBeTruthy();
  });

  it("tells a user whose entry is already ticked to remove it with minus and add it again with plus", () => {
    render(<AccessibilityPermissionDialog onDismiss={vi.fn()} />);
    expect(screen.getByText(/already ticked but it still fails, remove it with the - button, add it again with the \+ button, tick it, and restart HuMidi/)).toBeTruthy();
  });

  it("opens the settings pane with the Open System Settings button", () => {
    render(<AccessibilityPermissionDialog onDismiss={vi.fn()} />);
    fireEvent.click(screen.getByText("Open System Settings"));
    expect(tauriMocks.openAccessibilitySettings).toHaveBeenCalledTimes(1);
  });

  it("asks macOS for its own prompt with the Show macOS prompt button and stays open while access is denied", async () => {
    const onDismiss = vi.fn();
    render(<AccessibilityPermissionDialog onDismiss={onDismiss} />);
    fireEvent.click(screen.getByText("Show macOS prompt"));
    await waitFor(() => expect(tauriMocks.requestAccessibilityPermission).toHaveBeenCalledTimes(1));
    expect(onDismiss).not.toHaveBeenCalled();
  });

  it("closes itself when the prompt reports the permission was granted", async () => {
    tauriMocks.requestAccessibilityPermission.mockResolvedValue("granted");
    const onDismiss = vi.fn();
    render(<AccessibilityPermissionDialog onDismiss={onDismiss} />);
    fireEvent.click(screen.getByText("Show macOS prompt"));
    await waitFor(() => expect(onDismiss).toHaveBeenCalledTimes(1));
  });

  it("dismisses with Close and with the close button", () => {
    const onDismiss = vi.fn();
    render(<AccessibilityPermissionDialog onDismiss={onDismiss} />);
    fireEvent.click(screen.getByText("Close"));
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(onDismiss).toHaveBeenCalledTimes(2);
  });

  it("does not crash when opening the settings fails", async () => {
    tauriMocks.openAccessibilitySettings.mockRejectedValue("open failed");
    render(<AccessibilityPermissionDialog onDismiss={vi.fn()} />);
    fireEvent.click(screen.getByText("Open System Settings"));
    await waitFor(() => expect(tauriMocks.openAccessibilitySettings).toHaveBeenCalled());
    expect(screen.getByText("Accessibility permission needed")).toBeTruthy();
  });
});
