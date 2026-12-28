import { describe, expect, it } from "vitest";
import { sheetStepAt } from "./sheetPosition";

describe("sheetStepAt", () => {
  const steps = [
    { measure: 0, offset: 0 },
    { measure: 0, offset: 0.5 },
    { measure: 1, offset: 0 },
  ];
  const boundaries: [number, number][] = [
    [0, 2],
    [2, 6],
  ];

  it("follows the measure times, including a slower measure", () => {
    expect(sheetStepAt(steps, boundaries, 0)).toBe(0);
    expect(sheetStepAt(steps, boundaries, 1.5)).toBe(1);
    expect(sheetStepAt(steps, boundaries, 5)).toBe(2);
  });
});
