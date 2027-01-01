import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { MoreHorizontal } from "lucide-react";
import { FOCUS_RING } from "./fieldContext.ts";

export interface RowMenuItem {
  label: string;
  onSelect: () => void;
  destructive?: boolean;
}

interface RowMenuProps {
  /** Names the button, e.g. "更多操作：<item title>". */
  label: string;
  items: RowMenuItem[];
  /** Keeps the menu closed while an action runs. Not `disabled`, which would drop keyboard focus. */
  busy?: boolean;
}

/** A list row's secondary actions. The row must be `relative`: below 768px the panel spans its full width. */
export default function RowMenu({ label, items, busy = false }: RowMenuProps) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const startAtEnd = useRef(false);

  const menuItems = () => [...menu.current!.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')];

  useEffect(() => {
    if (!open) return;
    // Focusing an item only scrolls to that item. jsdom has no scrollIntoView.
    menu.current!.scrollIntoView?.({ block: "nearest" });
    const all = menuItems();
    all[startAtEnd.current ? all.length - 1 : 0].focus();
  }, [open]);

  const openMenu = (atEnd = false) => {
    if (busy) return;
    startAtEnd.current = atEnd;
    setOpen(true);
  };

  const closeMenu = () => {
    setOpen(false);
    button.current!.focus();
  };

  const handleButtonKeyDown = (event: KeyboardEvent) => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    openMenu(event.key === "ArrowUp");
  };

  const handleMenuKeyDown = (event: KeyboardEvent) => {
    const all = menuItems();
    const current = all.indexOf(document.activeElement as HTMLButtonElement);
    const target = {
      ArrowDown: (current + 1) % all.length,
      ArrowUp: (current - 1 + all.length) % all.length,
      Home: 0,
      End: all.length - 1,
    }[event.key];
    if (target !== undefined) {
      event.preventDefault();
      all[target].focus();
    } else if (event.key === "Escape") {
      event.preventDefault();
      closeMenu();
    }
  };

  return (
    <div
      className="md:relative"
      // Tab leaves the menu and closes it.
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <button
        ref={button}
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-disabled={busy || undefined}
        onClick={() => openMenu()}
        onKeyDown={handleButtonKeyDown}
        className={`relative inline-flex h-11 w-11 items-center justify-center rounded-md text-text-secondary transition-colors duration-150 hover:text-text-primary aria-disabled:cursor-not-allowed aria-disabled:opacity-40 md:h-9 md:w-9 ${FOCUS_RING}`}
      >
        <MoreHorizontal size={16} aria-hidden="true" />
      </button>

      {open && (
        <>
          {/* Catches the click that dismisses the menu, so it does not also open the row underneath. */}
          <div aria-hidden="true" className="fixed inset-0 z-10" onClick={closeMenu} />
          <div
            ref={menu}
            id={id}
            role="menu"
            aria-label={label}
            onKeyDown={handleMenuKeyDown}
            className="absolute inset-x-0 top-full z-20 rounded-lg border border-border-strong bg-surface p-1 md:left-auto md:w-48"
          >
            {items.map((item) => (
              <button
                key={item.label}
                type="button"
                role="menuitem"
                tabIndex={-1}
                onClick={() => {
                  // Focus returns to the button first, so a dialog opened here gives it back on closing.
                  closeMenu();
                  item.onSelect();
                }}
                className={`flex min-h-11 w-full items-center rounded-md px-3 text-left text-small font-medium hover:bg-surface-raised md:min-h-9 ${FOCUS_RING} focus-visible:-outline-offset-2 ${
                  item.destructive ? "text-danger" : "text-text-primary"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
