import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SOURCEFORGE_URL, UpdateAvailableModal } from "./UpdateAvailableModal";

const openUrl = vi.hoisted(() => vi.fn());
vi.mock("@tauri-apps/plugin-opener", () => ({ openUrl }));

const installAppUpdate = vi.hoisted(() => vi.fn());
vi.mock("../lib/tauri", () => ({ installAppUpdate }));

const RELEASES_URL = "https://example.test/releases/latest";
const LABELS = ["Update", "GitHub", "SourceForge", "Cancel"];

function renderModal(onDismiss = vi.fn()) {
  render(
    <UpdateAvailableModal currentVersion="2.1.6" latestVersion="v2.2.0" releasesUrl={RELEASES_URL} onDismiss={onDismiss} />,
  );
  return onDismiss;
}

function button(label: string) {
  return screen.getByText(label).closest("button")!;
}

describe("UpdateAvailableModal", () => {
  beforeEach(() => {
    openUrl.mockReset();
    installAppUpdate.mockReset();
    installAppUpdate.mockResolvedValue(undefined);
  });

  it("states the current and latest versions", () => {
    renderModal();
    expect(screen.getByText(/current: 2\.1\.6, latest: v2\.2\.0/)).toBeTruthy();
  });

  it("offers Update, GitHub, SourceForge and Cancel", () => {
    renderModal();
    for (const label of LABELS) expect(screen.getByText(label)).toBeTruthy();
  });

  it("tells the user the app restarts after an update", () => {
    renderModal();
    expect(screen.getByText(/restart/i)).toBeTruthy();
  });

  it("installs nothing until Update is pressed", () => {
    renderModal();
    expect(installAppUpdate).not.toHaveBeenCalled();
  });

  it("installs the version the user was shown when Update is pressed", () => {
    renderModal();
    fireEvent.click(screen.getByText("Update"));
    expect(installAppUpdate).toHaveBeenCalledTimes(1);
    expect(installAppUpdate).toHaveBeenCalledWith("v2.2.0");
  });

  it("marks Update as the accent button and the rest as plain", () => {
    renderModal();
    expect(button("Update").className).toContain("btn--accent");
    for (const label of ["GitHub", "SourceForge", "Cancel"]) {
      expect(button(label).className).not.toContain("btn--accent");
    }
  });

  it("shows Updating and disables every button while the install runs", () => {
    installAppUpdate.mockReturnValue(new Promise(() => {}));
    renderModal();
    fireEvent.click(screen.getByText("Update"));
    expect(screen.getByText("Updating...")).toBeTruthy();
    expect(screen.queryByText("Update")).toBeNull();
    for (const label of ["Updating...", "GitHub", "SourceForge", "Cancel"]) {
      expect(button(label).disabled).toBe(true);
    }
  });

  it("does not start a second install on a second press while one runs", () => {
    installAppUpdate.mockReturnValue(new Promise(() => {}));
    renderModal();
    fireEvent.click(screen.getByText("Update"));
    fireEvent.click(screen.getByText("Updating..."));
    expect(installAppUpdate).toHaveBeenCalledTimes(1);
  });

  it("shows the failure reason and lets the user try again or use the manual links", async () => {
    installAppUpdate.mockRejectedValueOnce("the download failed");
    renderModal();
    fireEvent.click(screen.getByText("Update"));
    await waitFor(() => expect(screen.getByText(/the download failed/)).toBeTruthy());
    for (const label of LABELS) expect(button(label).disabled).toBe(false);
    fireEvent.click(screen.getByText("Update"));
    expect(installAppUpdate).toHaveBeenCalledTimes(2);
  });

  it("shows an Error object's message", async () => {
    installAppUpdate.mockRejectedValueOnce(new Error("signature mismatch"));
    renderModal();
    fireEvent.click(screen.getByText("Update"));
    await waitFor(() => expect(screen.getByText(/signature mismatch/)).toBeTruthy());
  });

  it("clears the earlier failure when the install is tried again", async () => {
    installAppUpdate.mockRejectedValueOnce("first failure");
    renderModal();
    fireEvent.click(screen.getByText("Update"));
    await waitFor(() => expect(screen.getByText(/first failure/)).toBeTruthy());
    installAppUpdate.mockReturnValueOnce(new Promise(() => {}));
    fireEvent.click(screen.getByText("Update"));
    expect(screen.queryByText(/first failure/)).toBeNull();
  });

  it("labels the manual buttons GitHub and SourceForge, not the long wording", () => {
    renderModal();
    expect(screen.queryByText("To GitHub Releases")).toBeNull();
    expect(screen.queryByText("To SourceForge")).toBeNull();
  });

  it("puts the GitHub logo on the GitHub button only", () => {
    renderModal();
    expect(button("GitHub").querySelectorAll("svg")).toHaveLength(1);
    for (const label of ["Update", "SourceForge", "Cancel"]) {
      expect(button(label).querySelectorAll("svg")).toHaveLength(0);
    }
  });

  it("uses the standard button size instead of the large one", () => {
    renderModal();
    for (const label of LABELS) {
      expect(button(label).className).not.toContain("btn--lg");
    }
  });

  it("is a compact modal", () => {
    renderModal();
    const modal = document.querySelector(".modal") as HTMLElement;
    expect(modal.style.width).toBe("520px");
    expect(modal.style.height).toBe("224px");
  });

  it("opens the releases page from the GitHub button without installing", () => {
    renderModal();
    fireEvent.click(screen.getByText("GitHub"));
    expect(openUrl).toHaveBeenCalledWith(RELEASES_URL);
    expect(installAppUpdate).not.toHaveBeenCalled();
  });

  it("opens SourceForge from the SourceForge button without installing", () => {
    renderModal();
    fireEvent.click(screen.getByText("SourceForge"));
    expect(openUrl).toHaveBeenCalledWith(SOURCEFORGE_URL);
    expect(installAppUpdate).not.toHaveBeenCalled();
  });

  it("dismisses with Cancel without opening or installing anything", () => {
    const onDismiss = renderModal();
    fireEvent.click(screen.getByText("Cancel"));
    expect(onDismiss).toHaveBeenCalledTimes(1);
    expect(openUrl).not.toHaveBeenCalled();
    expect(installAppUpdate).not.toHaveBeenCalled();
  });
});
