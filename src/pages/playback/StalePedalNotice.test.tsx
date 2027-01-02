import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { STALE_PEDAL_TEXT, StalePedalNotice } from "./StalePedalNotice";

describe("StalePedalNotice", () => {
  it("shows the warning when the pedal is stale", () => {
    render(<StalePedalNotice visible />);
    expect(screen.getByRole("status")).toHaveTextContent(STALE_PEDAL_TEXT);
  });

  it("renders nothing when the pedal is not stale", () => {
    const { container } = render(<StalePedalNotice visible={false} />);
    expect(container).toBeEmptyDOMElement();
  });
});
