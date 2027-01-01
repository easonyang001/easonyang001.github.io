import { useId } from "react";

export interface LabSegmentedOption<T extends string> {
  value: T;
  label: string;
}

interface LabSegmentedProps<T extends string> {
  label: string;
  options: readonly LabSegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
}

// Native radios give one tab stop, arrow keys, and "n of m" for free. Each
// input covers its segment, so the touch target is the segment itself.
// Overlapping -1px margins keep dividers single when options wrap to new rows.
// The 45px minimum is a 44px target plus the 1px border outside the input.
export function LabSegmented<T extends string>({ label, options, value, onChange }: LabSegmentedProps<T>) {
  const id = useId();
  return (
    <div role="radiogroup" aria-labelledby={id}>
      <p id={id} className="mb-2 font-mono text-mono-label uppercase text-text-secondary">
        {label}
      </p>
      <div className="flex flex-wrap overflow-hidden rounded-md border border-border-strong">
        {options.map((option) => (
          <label
            key={option.value}
            className="relative -mb-px -mr-px flex min-w-[45px] max-w-full flex-auto border-b border-r border-border-strong"
          >
            <input
              type="radio"
              name={id}
              value={option.value}
              checked={option.value === value}
              onChange={() => onChange(option.value)}
              className="peer absolute inset-0 h-full w-full cursor-pointer appearance-none outline-none"
            />
            <span className="pointer-events-none flex min-h-11 w-full min-w-0 items-center justify-center border-b-2 border-transparent px-3 py-2 text-center text-small font-medium text-text-secondary transition-colors duration-150 [overflow-wrap:anywhere] peer-checked:border-accent peer-checked:bg-accent-subtle peer-checked:text-accent-hover peer-hover:text-text-primary peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:-outline-offset-2 peer-focus-visible:outline-accent">
              {option.label}
            </span>
          </label>
        ))}
      </div>
    </div>
  );
}
