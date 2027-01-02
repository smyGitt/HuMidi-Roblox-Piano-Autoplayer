import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createPortal } from "react-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PlaylistTab } from "./PlaylistTab";

// Stands in for the dialog: portaled to the body from inside the song's row.
vi.mock("../../components/SongSettingsButton", () => ({
  SongSettingsButton: () => createPortal(<input type="range" aria-label="a slider" />, document.body),
}));
vi.mock("../../components/useSongMenu", () => ({ useSongMenu: () => ({ element: null, open: vi.fn() }) }));
vi.mock("../../state/LogContext", () => ({ useLog: () => ({ appendLog: vi.fn() }) }));
vi.mock("../../state/useDurations", () => ({ useDurations: () => ({}) }));
vi.mock("../../state/PlaylistContext", () => ({
  MAX_PREPARE_LIMIT: 50,
  usePlaylist: () => ({
    playlists: [{ id: "p", name: "Mine", files: ["/m/a.mid"] }],
    selectedId: "p",
    select: vi.fn(),
    setDropOver: vi.fn(),
    loop: "off",
    prepareLimit: 5,
    status: {},
    problems: {},
  }),
}));

/** False when the press was swallowed, which stops a control from working. */
const press = (element: Element) =>
  fireEvent(element, new MouseEvent("pointerdown", { bubbles: true, cancelable: true, button: 0 }));

describe("PlaylistTab song rows", () => {
  afterEach(cleanup);

  it("drags from the title but leaves a dialog opened from the row alone", () => {
    render(<PlaylistTab />);
    expect(press(screen.getByLabelText("a slider"))).toBe(true);
    expect(press(screen.getByText("a"))).toBe(false);
  });
});
