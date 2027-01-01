import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import LoginForm from "../LoginForm.tsx";
import Button from "./Button.tsx";

interface ReauthDialogProps {
  error: Error | null;
  onLogin: (username: string, password: string) => Promise<void>;
  /** Esc: close and stay on the page, so a stray key press cannot lose edits. */
  onDismiss: () => void;
  onLeave: () => void;
}

/** Asks for a new login on top of the current page. Open while mounted, like ConfirmDialog. */
export default function ReauthDialog({ error, onLogin, onDismiss, onLeave }: ReauthDialogProps) {
  const id = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  // Read while rendering: the form's autofocus runs before the effect below.
  const [trigger] = useState(() => document.activeElement);

  useLayoutEffect(() => {
    const dialog = dialogRef.current!;
    dialog.showModal();
    dialog.querySelector("input")!.focus();
    return () => {
      dialog.close();
      if (trigger instanceof HTMLElement && trigger !== document.body) trigger.focus();
      // A save button is disabled while its request waits, so it cannot take focus back.
      if (document.activeElement !== trigger || trigger === document.body) {
        document.getElementById("admin-main")?.focus({ preventScroll: true });
      }
    };
  }, [trigger]);

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape") {
      event.preventDefault();
      onDismiss();
    } else if (event.key === "Tab") {
      // showModal() makes the page inert, but Tab could still leave for the browser's own controls.
      const controls = dialogRef.current!.querySelectorAll<HTMLElement>("input, button:enabled");
      const first = controls[0];
      const last = controls[controls.length - 1];
      const [edge, wrapTo] = event.shiftKey ? [first, last] : [last, first];
      if (document.activeElement === edge) {
        event.preventDefault();
        wrapTo.focus();
      }
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-description`}
      onKeyDown={handleKeyDown}
      // Close requests that are not an Esc keydown here, such as Android's back gesture.
      onCancel={(event) => {
        event.preventDefault();
        onDismiss();
      }}
      className="m-auto w-[calc(100%-48px)] max-w-md rounded-lg border border-border bg-surface p-8 text-text-primary backdrop:bg-background/80"
    >
      <h2 id={`${id}-title`} className="text-h3 text-text-primary">
        工作階段已到期，請重新登入
      </h2>
      <p id={`${id}-description`} className="mb-6 mt-3 text-body text-text-secondary">
        登入後會自動繼續剛才的操作，已填寫的內容會保留。
      </p>
      <LoginForm error={error} onLogin={onLogin} />
      <Button variant="text" onClick={onLeave} className="mt-4 w-full">
        放棄未儲存的內容，回到登入頁
      </Button>
    </dialog>
  );
}
