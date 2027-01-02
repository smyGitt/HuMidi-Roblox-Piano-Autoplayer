import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SongOptionsMenu } from "./SongOptionsMenu";

function open(over: Partial<React.ComponentProps<typeof SongOptionsMenu>> = {}) {
  const props = { onEditThumbnail: vi.fn(), onEditTitle: vi.fn(), ...over };
  render(<SongOptionsMenu {...props} />);
  fireEvent.click(screen.getByRole("button", { name: "Song options" }));
  return props;
}

describe("SongOptionsMenu", () => {
  it("has no Add to playlist item unless the page gives an action", () => {
    open();
    expect(screen.queryByRole("menuitem", { name: "Add to playlist" })).toBeNull();
  });

  it("Add to playlist runs its action and closes the menu", () => {
    const onAddToPlaylist = vi.fn();
    open({ onAddToPlaylist });
    fireEvent.click(screen.getByRole("menuitem", { name: "Add to playlist" }));
    expect(onAddToPlaylist).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("menu")).toBeNull();
  });
});
