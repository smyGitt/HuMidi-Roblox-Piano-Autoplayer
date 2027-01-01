import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SongCredit } from "./SongCredit";

const opener = vi.hoisted(() => ({ openUrl: vi.fn() }));
vi.mock("@tauri-apps/plugin-opener", () => opener);

const URL = "https://musescore.com/user/123/scores/456";

beforeEach(() => {
  opener.openUrl.mockReset();
});

describe("SongCredit", () => {
  it("credits the author by name and links to the MuseScore score", () => {
    render(<SongCredit origin={{ url: URL, author: "Jane Composer" }} />);
    expect(screen.getByText(/MIDI from MuseScore by/)).toBeInTheDocument();
    expect(screen.getByText("Jane Composer")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View score on MuseScore" })).toHaveAttribute("href", URL);
  });

  it("still shows the link when the author is not known", () => {
    render(<SongCredit origin={{ url: URL, author: null }} />);
    expect(screen.getByText("MIDI from MuseScore")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View score on MuseScore" })).toBeInTheDocument();
  });

  it("opens the link in the system browser instead of inside the app", () => {
    render(<SongCredit origin={{ url: URL, author: "Jane" }} />);
    const click = fireEvent.click(screen.getByRole("link", { name: "View score on MuseScore" }));
    expect(opener.openUrl).toHaveBeenCalledWith(URL);
    expect(click).toBe(false);
  });

  it("shows nothing for a song that did not come from MuseScore", () => {
    const { container } = render(<SongCredit origin={null} />);
    expect(container).toBeEmptyDOMElement();
    const missing = render(<SongCredit origin={undefined} />);
    expect(missing.container).toBeEmptyDOMElement();
  });

  it("does not link to anything that is not an https MuseScore page", () => {
    render(<SongCredit origin={{ url: "javascript:alert(1)", author: "Jane" }} />);
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.getByText("Jane")).toBeInTheDocument();
  });
});
