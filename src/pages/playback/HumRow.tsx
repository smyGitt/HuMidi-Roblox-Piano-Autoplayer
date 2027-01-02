import { ToggleSwitch } from "../../components/ToggleSwitch";
import { SliderSpinbox } from "../../components/SliderSpinbox";
import { RangeSliderSpinbox } from "../../components/RangeSliderSpinbox";
import { InfoTip } from "../../components/InfoTip";
import { Label } from "../../components/Label";

interface HumRowProps {
  name: string;
  desc: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  min: number;
  max: number;
  value: number;
  suffix: string;
  decimals?: number;
  onValueChange: (value: number) => void;
  /** Gives the slider a second handle: `value` is the upper end, this the lower. */
  range?: { low: number; onChange: (low: number, high: number) => void };
}

export function HumRow({
  name,
  desc,
  checked,
  onCheckedChange,
  min,
  max,
  value,
  suffix,
  decimals,
  onValueChange,
  range,
}: HumRowProps) {
  return (
    <div className="hum-row">
      <ToggleSwitch checked={checked} onChange={onCheckedChange} ariaLabel={name} />
      <div className="control-row">
        <span className="hum-row__title" onClick={() => onCheckedChange(!checked)}>
          <Label>{name}</Label>
        </span>
        {desc && <InfoTip text={desc} />}
      </div>
      {range ? (
        <RangeSliderSpinbox
          name={name}
          min={min}
          max={max}
          low={range.low}
          high={value}
          suffix={suffix}
          decimals={decimals}
          disabled={!checked}
          onChange={range.onChange}
        />
      ) : (
        <SliderSpinbox
          min={min}
          max={max}
          value={value}
          suffix={suffix}
          decimals={decimals}
          disabled={!checked}
          onChange={onValueChange}
        />
      )}
    </div>
  );
}

/** A setting that only shapes the row above it, so it has no switch of its own. */
export function HumSubRow({
  name,
  desc,
  disabled,
  min,
  max,
  value,
  suffix,
  onChange,
}: {
  name: string;
  desc: string;
  disabled: boolean;
  min: number;
  max: number;
  value: number;
  suffix: string;
  onChange: (value: number) => void;
}) {
  return (
    <div className="hum-row hum-row__indent">
      <span />
      <div className="control-row">
        <Label>{name}</Label>
        <InfoTip text={desc} />
      </div>
      <SliderSpinbox min={min} max={max} value={value} suffix={suffix} decimals={0} disabled={disabled} onChange={onChange} />
    </div>
  );
}
