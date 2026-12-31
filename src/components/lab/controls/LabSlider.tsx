import { useId } from "react";

interface LabSliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
  /** Visible value, e.g. `(v) => v.toFixed(2)`. */
  format?: (value: number) => string;
  /** Spoken value (`aria-valuetext`) when the visible one reads badly, e.g. "90 degrees". */
  valueText?: (value: number) => string;
  disabled?: boolean;
}

// The input itself is 44px tall, so the whole strip is the touch target; only
// the 2px track and 16px thumb are drawn. The value is aria-hidden because the
// range input already announces it through aria-valuetext.
export function LabSlider({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
  format = String,
  valueText = format,
  disabled,
}: LabSliderProps) {
  const id = useId();
  return (
    <div>
      <div className="flex items-baseline justify-between gap-4">
        <label htmlFor={id} className="min-w-0 break-words font-mono text-mono-label uppercase text-text-secondary">
          {label}
        </label>
        <span aria-hidden="true" className="readout shrink-0 text-small text-text-primary">
          {format(value)}
        </span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        aria-valuetext={valueText(value)}
        onChange={(event) => onChange(Number(event.target.value))}
        className="lab-slider"
      />
    </div>
  );
}
