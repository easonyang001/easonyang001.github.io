// @vitest-environment jsdom
import { act, StrictMode, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ConfirmDialog from "./ConfirmDialog.tsx";

let root: Root;
let host: HTMLDivElement;
const onConfirm = vi.fn();
const onCancel = vi.fn();

function Harness() {
  const [open, setOpen] = useState(false);
  const closeWith = (callback: () => void) => () => {
    setOpen(false);
    callback();
  };
  return (
    <>
      <button id="trigger" onClick={() => setOpen(true)}>
        開啟
      </button>
      {open && (
        <ConfirmDialog
          title="刪除這份草稿？"
          description="刪除後無法復原。"
          destructive
          onConfirm={closeWith(onConfirm)}
          onCancel={closeWith(onCancel)}
        />
      )}
    </>
  );
}

const trigger = () => host.querySelector<HTMLButtonElement>("#trigger")!;
const dialog = () => host.querySelector("dialog");
const button = (label: string) =>
  [...dialog()!.querySelectorAll("button")].find((element) => element.textContent === label)!;
const press = (key: string, shiftKey = false) => {
  const event = new KeyboardEvent("keydown", { key, shiftKey, bubbles: true, cancelable: true });
  act(() => void document.activeElement!.dispatchEvent(event));
  return event;
};

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  // jsdom does not implement modal dialogs.
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  onConfirm.mockClear();
  onCancel.mockClear();
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  act(() => root.render(<StrictMode><Harness /></StrictMode>));
  trigger().focus();
  act(() => trigger().click());
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

describe("ConfirmDialog", () => {
  it("opens as a labelled alertdialog with the safe choice focused", () => {
    const text = (attribute: string) => document.getElementById(dialog()!.getAttribute(attribute)!)?.textContent;
    expect(dialog()!.open).toBe(true);
    expect(dialog()!.getAttribute("role")).toBe("alertdialog");
    expect(text("aria-labelledby")).toBe("刪除這份草稿？");
    expect(text("aria-describedby")).toBe("刪除後無法復原。");
    expect(document.activeElement).toBe(button("取消"));
    expect(button("確認").className).toContain("text-danger");
  });

  it("keeps Tab inside the dialog in both directions", () => {
    expect(press("Tab", true).defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(button("確認"));
    expect(press("Tab").defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(button("取消"));
    // Between the two buttons the browser moves focus itself.
    expect(press("Tab").defaultPrevented).toBe(false);
  });

  it.each([
    ["Esc", () => press("Escape"), onCancel, onConfirm],
    ["a native close request", () => act(() => void dialog()!.dispatchEvent(new Event("cancel", { cancelable: true }))), onCancel, onConfirm],
    ["the cancel button", () => act(() => button("取消").click()), onCancel, onConfirm],
    ["the confirm button", () => act(() => button("確認").click()), onConfirm, onCancel],
  ])("closes on %s and returns focus to the trigger", (_, close, called, notCalled) => {
    close();
    expect(called).toHaveBeenCalledTimes(1);
    expect(notCalled).not.toHaveBeenCalled();
    expect(dialog()).toBeNull();
    expect(document.activeElement).toBe(trigger());
  });
});
