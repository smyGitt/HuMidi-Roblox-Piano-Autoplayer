import type { CSSProperties } from "react";
import { NumberInput } from "./Field";
import "./RangeSliderSpinbox.css";

interface RangeSliderSpinboxProps {
  name: string;
  min: number;
  max: number;
  low: number;
  high: number;
  suffix?: string;
  decimals?: number;
  disabled?: boolean;
  onChange: (low: number, high: number) => void;
}

/** A slider with two handles. Moving one past the other drags it along. */
export function RangeSliderSpinbox({
  name,
  min,
  max,
  low,
  high,
  suffix = "",
  decimals = 0,
  disabled,
  onChange,
}: RangeSliderSpinboxProps) {
  const step = decimals > 0 ? 1 / 10 ** decimals : 1;
  const clamp = (v: number) => Math.min(max, Math.max(min, v));
  const setLow = (v: number) => onChange(clamp(v), Math.max(high, clamp(v)));
  const setHigh = (v: number) => onChange(Math.min(low, clamp(v)), clamp(v));
  const percent = (v: number) => ((clamp(v) - min) / (max - min)) * 100;

  function box(value: number, label: string, set: (v: number) => void) {
    return (
      <NumberInput
        className="slider-spinbox__spinbox"
        aria-label={`${name} ${label}`}
        min={min}
        max={max}
        step={step}
        value={Number(value.toFixed(decimals))}
        disabled={disabled}
        onChange={(e) => {
          const v = Number(e.target.value);
          if (!Number.isNaN(v)) set(v);
        }}
      />
    );
  }

  function handle(value: number, label: string, set: (v: number) => void) {
    return (
      <input
        type="range"
        className="dual-range__input"
        aria-label={`${name} ${label} slider`}
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(e) => set(Number(e.target.value))}
      />
    );
  }

  return (
    <div className="slider-spinbox">
      {box(low, "from", setLow)}
      <div
        className={disabled ? "dual-range dual-range--disabled" : "dual-range"}
        style={{ "--low": `${percent(low)}%`, "--high": `${percent(high)}%` } as CSSProperties}
      >
        {handle(low, "from", setLow)}
        {handle(high, "to", setHigh)}
      </div>
      {box(high, "to", setHigh)}
      {suffix && <span className="slider-spinbox__suffix">{suffix}</span>}
    </div>
  );
}
