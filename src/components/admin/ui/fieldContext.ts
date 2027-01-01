import { createContext, useContext } from "react";

export interface FieldContextValue {
  id: string;
  labelId: string;
  describedBy?: string;
  invalid: boolean;
  required: boolean;
}

export const FieldContext = createContext<FieldContextValue | null>(null);

interface ControlProps {
  id?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: React.AriaAttributes["aria-invalid"];
  "aria-required"?: React.AriaAttributes["aria-required"];
}

/** Inside a Field, the Field's id always wins so its label cannot come loose. */
export function useFieldProps(props: ControlProps): ControlProps {
  const field = useContext(FieldContext);
  if (!field) return {};
  return {
    id: field.id,
    "aria-describedby": [props["aria-describedby"], field.describedBy].filter(Boolean).join(" ") || undefined,
    "aria-invalid": field.invalid || props["aria-invalid"],
    "aria-required": field.required || props["aria-required"],
  };
}

export const FOCUS_RING =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

// 16px text on small screens stops iOS zooming in on focus and gives a 44px target.
export const CONTROL_CLASS = `block min-h-11 w-full rounded-md border border-border bg-surface px-4 py-2 text-body text-text-primary placeholder:text-text-secondary aria-[invalid=true]:border-danger disabled:cursor-not-allowed disabled:opacity-60 md:min-h-0 md:text-small ${FOCUS_RING}`;
