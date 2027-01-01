import { describe, expect, it } from "vitest";
import { onCountSummary } from "./sectionSummaries";

describe("onCountSummary", () => {
  it("counts the switches that are on", () => {
    expect(onCountSummary([true, false, true])).toBe("2 on");
    expect(onCountSummary([false, false])).toBe("0 on");
  });
});
