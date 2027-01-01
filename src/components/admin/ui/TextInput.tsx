import { forwardRef, type ComponentPropsWithoutRef } from "react";
import { CONTROL_CLASS, useFieldProps } from "./fieldContext.ts";

const TextInput = forwardRef<HTMLInputElement, ComponentPropsWithoutRef<"input">>(function TextInput(
  { className = "", ...props },
  ref,
) {
  return <input ref={ref} type="text" {...props} {...useFieldProps(props)} className={`${CONTROL_CLASS} ${className}`} />;
});

export default TextInput;
