import { useId, type ReactNode } from "react";
import { FieldContext } from "./fieldContext.ts";

interface FieldProps {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  required?: boolean;
  id?: string;
  /** Exactly one TextInput, Textarea or Select. */
  children: ReactNode;
}

export default function Field({ label, hint, error, required = false, id, children }: FieldProps) {
  const generatedId = useId();
  const controlId = id ?? generatedId;
  const hintId = hint ? `${controlId}-hint` : undefined;
  const errorId = error ? `${controlId}-error` : undefined;
  const describedBy = [errorId, hintId].filter(Boolean).join(" ") || undefined;

  return (
    <FieldContext.Provider value={{ id: controlId, describedBy, invalid: Boolean(error), required }}>
      <div>
        <label htmlFor={controlId} className="mb-2 block text-small font-medium text-text-primary">
          {label}
          {required && <span className="font-normal text-text-secondary">（必填）</span>}
        </label>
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
