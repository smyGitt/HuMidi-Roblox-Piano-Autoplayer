import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppMenu } from "./AppMenu";
import { DISCORD_URL } from "../dialogs/DiscordRedirectDialog";

const openUrl = vi.hoisted(() => vi.fn());
vi.mock("@tauri-apps/plugin-opener", () => ({ openUrl }));

beforeEach(() => {
  openUrl.mockReset().mockResolvedValue(undefined);
});

function renderMenu(onHome = vi.fn(), onNavigate = vi.fn()) {
  render(<AppMenu activePage="settings" onNavigate={onNavigate} onHome={onHome} />);
  return { onHome, onNavigate };
}

describe("AppMenu home button", () => {
  it("calls onHome when clicked and navigates nowhere else", () => {
    const { onHome, onNavigate } = renderMenu();
    fireEvent.click(screen.getByRole("button", { name: "Home" }));
    expect(onHome).toHaveBeenCalledTimes(1);
    expect(onNavigate).not.toHaveBeenCalled();
  });

  it("sits left of the settings menu button and before the Discord button", () => {
    renderMenu();
    const home = screen.getByRole("button", { name: "Home" });
    const menu = screen.getByRole("button", { name: "Menu" });
    const discord = screen.getByRole("button", { name: "Discord" });
    expect(home.compareDocumentPosition(menu) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(menu.compareDocumentPosition(discord) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe("AppMenu Discord button", () => {
  it("asks before leaving the app and opens nothing until confirmed", () => {
    renderMenu();
    fireEvent.click(screen.getByRole("button", { name: "Discord" }));
    expect(screen.getByText("Open Discord")).toBeTruthy();
    expect(openUrl).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(openUrl).toHaveBeenCalledWith(DISCORD_URL);
    expect(screen.queryByText("Open Discord")).toBeNull();
  });

  it("closes the dialog on Cancel without opening the link", () => {
    renderMenu();
    fireEvent.click(screen.getByRole("button", { name: "Discord" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByText("Open Discord")).toBeNull();
    expect(openUrl).not.toHaveBeenCalled();
  });
});

describe("AppMenu menu items", () => {
  it("lists only Settings, Debug and About, with no Playback or Visualizer entry", () => {
    renderMenu();
    fireEvent.click(screen.getByRole("button", { name: "Menu" }));
    const items = screen.getAllByRole("menuitem").map((item) => item.textContent);
    expect(items).toEqual(["Settings", "Debug", "About"]);
    expect(screen.queryByRole("menuitem", { name: "Playback" })).toBeNull();
    expect(screen.queryByRole("menuitem", { name: "Visualizer" })).toBeNull();
  });

  it("navigates to the page of the item that is pressed", () => {
    const { onNavigate } = renderMenu();
    fireEvent.click(screen.getByRole("button", { name: "Menu" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "About" }));
    expect(onNavigate).toHaveBeenCalledWith("license");
  });
});
