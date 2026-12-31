import { useId, useLayoutEffect, useRef, type KeyboardEvent, type ReactNode } from "react";
import Button from "./Button.tsx";

interface ConfirmDialogProps {
  title: string;
  description: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  /** Uses the danger button for actions that cannot be undone. */
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/** Open while mounted: the caller renders it to ask, and stops rendering it on either callback. */
export default function ConfirmDialog({
  title,
  description,
  confirmLabel = "確認",
  cancelLabel = "取消",
  destructive = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const id = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);

  useLayoutEffect(() => {
    const dialog = dialogRef.current!;
    const trigger = document.activeElement;
    dialog.showModal();
    cancelRef.current!.focus();
    return () => {
      dialog.close();
      if (trigger instanceof HTMLElement) trigger.focus();
    };
  }, []);

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape") {
      event.preventDefault();
      onCancel();
    } else if (event.key === "Tab") {
      // showModal() makes the page inert, but Tab could still leave for the browser's own controls.
      const [edge, wrapTo] = event.shiftKey ? [cancelRef, confirmRef] : [confirmRef, cancelRef];
      if (document.activeElement === edge.current) {
        event.preventDefault();
        wrapTo.current!.focus();
      }
    }
  };

  return (
    <dialog
      ref={dialogRef}
      role="alertdialog"
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-description`}
      onKeyDown={handleKeyDown}
      // Close requests that are not an Esc keydown here, such as Android's back gesture.
      onCancel={(event) => {
        event.preventDefault();
        onCancel();
      }}
      className="m-auto w-[calc(100%-48px)] max-w-md rounded-lg border border-border bg-surface p-8 text-text-primary backdrop:bg-background/80"
    >
      <h2 id={`${id}-title`} className="text-h3 text-text-primary">
        {title}
      </h2>
      <div id={`${id}-description`} className="mt-3 break-words text-body text-text-secondary">
        {description}
      </div>
      <div className="mt-8 flex justify-end gap-3">
        <Button ref={cancelRef} variant="secondary" onClick={onCancel}>
          {cancelLabel}
        </Button>
        <Button ref={confirmRef} variant={destructive ? "danger" : "primary"} onClick={onConfirm}>
          {confirmLabel}
        </Button>
      </div>
    </dialog>
  );
}
