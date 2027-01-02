import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { LoadFlowFooter } from "./LoadFlowFooter";


describe("LoadFlowFooter", () => {
  it("names the last step's button Load and play by default", () => {
    render(<LoadFlowFooter step={"humanize"} onCancel={vi.fn()} onNext={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Load and play" })).toBeTruthy();
  });

  it("uses a custom label on the last step", () => {
    render(<LoadFlowFooter step={"humanize"} finishLabel="Generate saves" onCancel={vi.fn()} onNext={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Generate saves" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Load and play" })).toBeNull();
  });

  it("keeps Next on the earlier steps whatever the label", () => {
    render(<LoadFlowFooter step="parts" finishLabel="Generate saves" onCancel={vi.fn()} onNext={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Next" })).toBeTruthy();
  });
});
