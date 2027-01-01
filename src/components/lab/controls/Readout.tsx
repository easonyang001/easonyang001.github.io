import { useThrottledValue } from "./useThrottledValue.ts";

const ANNOUNCE_INTERVAL_MS = 1000;

interface ReadoutProps {
  label: string;
  /** Already formatted, e.g. `energy.toFixed(3)`. */
  value: string;
  unit?: string;
  /** Spoken value when the visible one reads badly, e.g. "plus state" for "|+⟩". */
  valueText?: string;
  /** Turn off for secondary numbers, so one change does not announce several readouts. */
  live?: boolean;
}

// The visible number updates every frame; screen readers get a separate copy
// that changes at most once per second.
export function Readout({ label, value, unit, valueText, live = true }: ReadoutProps) {
  const spoken = valueText ?? (unit ? `${value} ${unit}` : value);
  const announced = useThrottledValue(spoken, ANNOUNCE_INTERVAL_MS);
  return (
    <div role="group" aria-label={label} className="relative">
      <div
        aria-hidden="true"
        className="flex min-h-11 flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2"
      >
        <span className="min-w-0 break-words font-mono text-mono-label uppercase text-text-secondary">{label}</span>
        <span className="readout min-w-0 break-words text-body text-text-primary">
          {value}
          {unit && <span className="ml-1 text-small text-text-secondary">{unit}</span>}
        </span>
      </div>
      <span className="sr-only" aria-live={live ? "polite" : undefined} aria-atomic={live ? "true" : undefined}>
        {label}: {announced}
      </span>
    </div>
  );
}
