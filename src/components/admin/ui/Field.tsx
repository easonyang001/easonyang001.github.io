import { useId, type ReactNode } from "react";
import { FieldContext } from "./fieldContext.ts";

interface FieldProps {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  required?: boolean;
  id?: string;
  /**
   * Set to false when the control is not a native input. The label is then plain
   * text, and the control names itself with the `labelId` from FieldContext.
   */
  nativeLabel?: boolean;
  /** Exactly one control that reads FieldContext, such as TextInput. */
  children: ReactNode;
}

export default function Field({ label, hint, error, required = false, id, nativeLabel = true, children }: FieldProps) {
  const generatedId = useId();
  const controlId = id ?? generatedId;
  const hintId = hint ? `${controlId}-hint` : undefined;
  const errorId = error ? `${controlId}-error` : undefined;
  const labelId = `${controlId}-label`;
  const Label = nativeLabel ? "label" : "span";
  const describedBy = [errorId, hintId].filter(Boolean).join(" ") || undefined;

  return (
    <FieldContext.Provider value={{ id: controlId, labelId, describedBy, invalid: Boolean(error), required }}>
      <div>
        <Label
          id={labelId}
          htmlFor={nativeLabel ? controlId : undefined}
          className="mb-2 block text-small font-medium text-text-primary"
        >
          {label}
          {required && <span className="font-normal text-text-secondary">（必填）</span>}
        </Label>
        {children}
        {error && (
          <p id={errorId} className="mt-2 text-small text-danger">
            {error}
          </p>
        )}
        {hint && (
          <p id={hintId} className="mt-2 text-small text-text-secondary">
            {hint}
          </p>
        )}
      </div>
    </FieldContext.Provider>
  );
}
