import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { VelocityHumanizeCard } from "./VelocityHumanizeCard";
import { DEFAULT_CONFIG } from "./types";

afterEach(cleanup);

function controls(patch: Partial<typeof DEFAULT_CONFIG>) {
  const view = render(<VelocityHumanizeCard config={{ ...DEFAULT_CONFIG, ...patch }} onChange={vi.fn()} />);
  return view.container.querySelector("fieldset") as HTMLFieldSetElement;
}

describe("VelocityHumanizeCard", () => {
  it("is locked until one of the velocity outputs is on", () => {
    expect(controls({}).disabled).toBe(true);
    expect(screen.getByText(/to unlock this setting/)).toBeTruthy();
  });

  it.each([{ midi_connect: true }, { velocity_keys: true }])("unlocks with %o", (patch) => {
    expect(controls(patch).disabled).toBe(false);
    expect(screen.queryByText(/to unlock this setting/)).toBeNull();
  });
});
