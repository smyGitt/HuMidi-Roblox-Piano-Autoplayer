import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { RangeSliderSpinbox } from "./RangeSliderSpinbox";

afterEach(cleanup);

function setup() {
  const onChange = vi.fn();
  render(<RangeSliderSpinbox name="Test" min={0} max={100} low={20} high={60} onChange={onChange} />);
  const move = (label: string, value: number) =>
    fireEvent.change(screen.getByLabelText(`Test ${label} slider`), { target: { value: String(value) } });
  return { onChange, move };
}

describe("RangeSliderSpinbox", () => {
  it("moves one end at a time", () => {
    const { onChange, move } = setup();
    move("from", 30);
    expect(onChange).toHaveBeenLastCalledWith(30, 60);
    move("to", 90);
    expect(onChange).toHaveBeenLastCalledWith(20, 90);
  });

  it("drags the other handle along instead of crossing it", () => {
    const { onChange, move } = setup();
    move("from", 80);
    expect(onChange).toHaveBeenLastCalledWith(80, 80);
    move("to", 5);
    expect(onChange).toHaveBeenLastCalledWith(5, 5);
  });
});
