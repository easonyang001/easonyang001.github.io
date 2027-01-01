import { useEffect, useRef, type ReactNode } from "react";
import Button from "./Button.tsx";

const TIME_FORMAT = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Taipei", hour: "2-digit", minute: "2-digit" });

interface SaveBarProps {
  saving: boolean;
  /** The last attempt failed and nothing was edited since. */
  failed: boolean;
  dirty: boolean;
  /** Epoch milliseconds of the last save. */
  savedAt: number | null;
  /** Shows a cancel button. */
  onCancel?: () => void;
  /** Saving is not possible right now, for a reason other than `saving`. */
  disabled?: boolean;
  /** Buttons after the save button, which then is no longer the primary one. */
  actions?: ReactNode;
  /** Error messages, shown here so they are visible from anywhere in a long form. */
  children?: ReactNode;
}

function saveStatus({ saving, failed, dirty, savedAt }: SaveBarProps): { text: string; className: string } {
  if (saving) return { text: "儲存中…", className: "text-text-secondary" };
  if (failed) return { text: "儲存失敗", className: "text-danger" };
  if (dirty) return { text: "未儲存的變更", className: "text-warning" };
  if (savedAt !== null) return { text: `已儲存 ${TIME_FORMAT.format(savedAt)}`, className: "text-text-secondary" };
  return { text: "", className: "" };
}

/** Stays at the bottom of the screen. Goes last inside the form it submits. */
export default function SaveBar(props: SaveBarProps) {
  const { saving, onCancel, disabled = false, actions, children } = props;
  const submit = useRef<HTMLButtonElement>(null);
  const status = saveStatus(props);

  useEffect(() => {
    const saveOnShortcut = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey || event.key.toLowerCase() !== "s") return;
      event.preventDefault();
      if (event.repeat || document.querySelector("dialog[open]")) return;
      submit.current!.click();
    };
    window.addEventListener("keydown", saveOnShortcut);
    return () => window.removeEventListener("keydown", saveOnShortcut);
  }, []);

  return (
    // The negative margins cancel the padding of AdminShell's <main>; from lg up, they only cover the focus rings beneath.
    <div className="sticky bottom-0 z-10 -mx-6 -mb-8 border-t border-border bg-background px-6 py-4 lg:-mx-1 lg:-mb-12 lg:px-1">
      <div className="max-h-40 space-y-4 overflow-y-auto [&>*:last-child]:mb-4">{children}</div>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p role="status" className={`text-small ${status.className}`}>
          {status.text}
        </p>
        <div className="flex gap-2">
          {onCancel && (
            <Button variant="secondary" onClick={onCancel}>
              取消
            </Button>
          )}
          {/* Not `disabled` while saving: that would drop the keyboard focus. The form ignores a second submit. */}
          <Button
            ref={submit}
            type="submit"
            variant={actions ? "secondary" : "primary"}
            aria-disabled={saving || disabled || undefined}
            className="aria-disabled:cursor-not-allowed aria-disabled:opacity-40"
          >
            儲存草稿
          </Button>
          {actions}
        </div>
      </div>
    </div>
  );
}
