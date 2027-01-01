import { forwardRef, type ComponentPropsWithoutRef } from "react";
import { CONTROL_CLASS, useFieldProps } from "./fieldContext.ts";

const Select = forwardRef<HTMLSelectElement, ComponentPropsWithoutRef<"select">>(function Select(
  { className = "", ...props },
  ref,
) {
  return <select ref={ref} {...props} {...useFieldProps(props)} className={`${CONTROL_CLASS} ${className}`} />;
});

export default Select;
