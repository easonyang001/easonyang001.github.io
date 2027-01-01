import { forwardRef, type ComponentPropsWithoutRef } from "react";
import { CONTROL_CLASS, useFieldProps } from "./fieldContext.ts";

const Textarea = forwardRef<HTMLTextAreaElement, ComponentPropsWithoutRef<"textarea">>(function Textarea(
  { className = "", ...props },
  ref,
) {
  return <textarea ref={ref} rows={4} {...props} {...useFieldProps(props)} className={`${CONTROL_CLASS} ${className}`} />;
});

export default Textarea;
