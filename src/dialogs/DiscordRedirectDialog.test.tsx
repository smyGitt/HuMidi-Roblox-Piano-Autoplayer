import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DiscordRedirectDialog, DISCORD_URL } from "./DiscordRedirectDialog";

const openUrl = vi.hoisted(() => vi.fn());
vi.mock("@tauri-apps/plugin-opener", () => ({ openUrl }));

beforeEach(() => {
  openUrl.mockReset().mockResolvedValue(undefined);
});

describe("DiscordRedirectDialog", () => {
  it("says it will leave the app for a browser or the Discord app", () => {
    render(<DiscordRedirectDialog onClose={vi.fn()} />);
    expect(screen.getByText("Open Discord")).toBeTruthy();
    expect(screen.getByText(/redirect you to your web browser or the Discord app/)).toBeTruthy();
  });

  it("opens the invite link and closes when confirmed", () => {
    const onClose = vi.fn();
    render(<DiscordRedirectDialog onClose={onClose} />);
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(openUrl).toHaveBeenCalledWith(DISCORD_URL);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("opens nothing when cancelled or closed", () => {
    const onClose = vi.fn();
    render(<DiscordRedirectDialog onClose={onClose} />);
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(openUrl).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
