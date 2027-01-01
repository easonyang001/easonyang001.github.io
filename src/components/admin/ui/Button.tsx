import { forwardRef, type ComponentPropsWithoutRef } from "react";
import { FOCUS_RING } from "./fieldContext.ts";

const VARIANT_CLASS = {
  primary: "border-transparent bg-accent-strong px-4 text-text-primary enabled:hover:bg-accent-strong/85",
  secondary:
    "border-border px-4 text-text-secondary enabled:hover:border-border-strong enabled:hover:text-text-primary",
  text: "border-transparent px-2 text-text-secondary enabled:hover:text-text-primary",
  danger: "border-danger px-4 text-danger enabled:hover:bg-danger/10",
};

interface ButtonProps extends ComponentPropsWithoutRef<"button"> {
  variant?: keyof typeof VARIANT_CLASS;
  /** Disables the button and shows busyLabel, so a request cannot be sent twice. */
  busy?: boolean;
  busyLabel?: string;
}

const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "primary", busy = false, busyLabel = "處理中…", disabled, className = "", children, ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      type="button"
      {...props}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-md border py-2 text-small font-medium disabled:cursor-not-allowed disabled:opacity-40 md:min-h-0 ${VARIANT_CLASS[variant]} ${FOCUS_RING} ${className}`}
    >
      {busy ? busyLabel : children}
    </button>
  );
});

export default Button;
