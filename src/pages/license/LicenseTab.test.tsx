import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { LicenseTab } from "./LicenseTab";

describe("LicenseTab", () => {
  it("shows the full MIT license text for HuMidi by default, not a paraphrase", () => {
    render(<LicenseTab />);
    expect(screen.getByText(/MIT License/)).toBeInTheDocument();
    expect(screen.getByText(/Copyright \(c\) 2026 smyGitt/)).toBeInTheDocument();
    expect(screen.getByText(/THE SOFTWARE IS PROVIDED "AS IS"/)).toBeInTheDocument();
  });

  it("switches to the PedalAI Dataset tab and shows the real dataset citations", () => {
    render(<LicenseTab />);
    fireEvent.click(screen.getByText("PedalAI Dataset"));
    expect(screen.getByText(/POP909/)).toBeInTheDocument();
    expect(screen.getByText(/GiantMIDI-Piano/)).toBeInTheDocument();
    expect(screen.getByText(/CC BY 4.0/)).toBeInTheDocument();
    expect(screen.getByText(/Saarland Music Data/)).toBeInTheDocument();
    expect(screen.getByText(/CC BY 3.0/)).toBeInTheDocument();
  });

  it("Third-Party Libraries lists the actual Rust/npm stack, not the old Python one", () => {
    render(<LicenseTab />);
    fireEvent.click(screen.getByText("Third-Party Libraries"));
    expect(screen.getByText(/tauri/)).toBeInTheDocument();
    expect(screen.getByText(/react-dom/)).toBeInTheDocument();
    expect(screen.getByText(/midly/)).toBeInTheDocument();
    expect(screen.queryByText(/PySide6/)).not.toBeInTheDocument();
    expect(screen.queryByText(/PyInstaller/)).not.toBeInTheDocument();
  });

  it("shows the full MIT license text for Phosphor Icons", () => {
    render(<LicenseTab />);
    fireEvent.click(screen.getByText("Phosphor Icons"));
    expect(screen.getByText(/Copyright \(c\) 2020 Phosphor Icons/)).toBeInTheDocument();
  });

  it("Thanks tab thanks Lancy for helping troubleshoot Mac issues", () => {
    render(<LicenseTab />);
    fireEvent.click(screen.getByText("Thanks"));
    expect(screen.getByText(/Thank you, Lancy/)).toBeInTheDocument();
    expect(screen.getByText(/troubleshoot/)).toBeInTheDocument();
    expect(screen.getByText(/Mac/)).toBeInTheDocument();
  });

  it("keeps the thanks out of the license and credits tabs", () => {
    render(<LicenseTab />);
    ["HuMidi", "PedalAI Dataset", "Third-Party Libraries", "Phosphor Icons"].forEach((name) => {
      fireEvent.click(screen.getByText(name));
      expect(screen.queryByText(/Lancy/)).not.toBeInTheDocument();
    });
  });

  it("puts Thanks after Phosphor Icons so persisted tab indexes keep pointing at the same license", () => {
    render(<LicenseTab />);
    const phosphor = screen.getByText("Phosphor Icons");
    const thanks = screen.getByText("Thanks");
    expect(phosphor.compareDocumentPosition(thanks) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("credits dl-librescore with its full MIT license text and a link to the project", () => {
    render(<LicenseTab />);
    fireEvent.click(screen.getByText("dl-librescore"));
    expect(screen.getByText(/github.com\/LibreScore\/dl-librescore/)).toBeInTheDocument();
    expect(screen.getByText(/MIT License/)).toBeInTheDocument();
    expect(screen.getByText(/Copyright \(c\) 2024 LibreScore/)).toBeInTheDocument();
    expect(screen.getByText(/THE SOFTWARE IS PROVIDED "AS IS"/)).toBeInTheDocument();
    expect(screen.getByText(/not an official MuseScore product/i)).toBeInTheDocument();
  });

  it("puts dl-librescore after Thanks so persisted tab indexes keep pointing at the same license", () => {
    render(<LicenseTab />);
    const thanks = screen.getByText("Thanks");
    const dl = screen.getByText("dl-librescore");
    expect(thanks.compareDocumentPosition(dl) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("keeps the dl-librescore credit out of the other license tabs", () => {
    render(<LicenseTab />);
    ["HuMidi", "PedalAI Dataset", "Third-Party Libraries", "Phosphor Icons", "Thanks"].forEach((name) => {
      fireEvent.click(screen.getByText(name));
      expect(screen.queryByText(/Copyright \(c\) 2024 LibreScore/)).not.toBeInTheDocument();
    });
  });
});
