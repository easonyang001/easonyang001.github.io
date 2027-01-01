// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AdminApp from "./AdminApp.tsx";

const LIST_PATH = "/admin/content/people";
const EDIT_PATH = `${LIST_PATH}/abc`;
const PERSON = { id: "abc", status: "draft", person_id: "sample", name: "[SAMPLE]", email: null };
const NEWS_DRAFT = {
  id: "abc",
  week_label: "[SAMPLE]",
  title: "[SAMPLE]",
  status: "draft",
  content_md: "[SAMPLE] text",
  sources: [],
  paper_intelligence: null,
  qa_report: null,
};

let root: Root;
let host: HTMLDivElement;
let writes: string[];
let answerSave: () => Response | Promise<Response>;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  // jsdom does not implement modal dialogs.
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  writes = [];
  answerSave = () => Response.json(PERSON);
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    const path = url.slice(url.indexOf("/api/"));
    if (init.method && init.method !== "GET") {
      writes.push(`${init.method} ${path}`);
      return answerSave();
    }
    if (path.endsWith("/drafts") || path.endsWith("/sync")) return Response.json([]);
    return Response.json(path.startsWith("/api/news/") ? NEWS_DRAFT : PERSON);
  });
  localStorage.setItem("mrama-admin-session-token", "test-token");
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  localStorage.clear();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** BrowserRouter, as in App.tsx: the guard works on its navigator and on window.history. */
async function open(path: string) {
  window.history.pushState(null, "", path);
  await act(async () =>
    root.render(
      <BrowserRouter>
        <Routes>
          <Route path="/admin/*" element={<AdminApp />} />
        </Routes>
      </BrowserRouter>,
    ),
  );
}
const path = () => window.location.pathname;
const heading = () => host.querySelector("h1")?.textContent;
const dialog = () => host.querySelector("dialog");
const status = () => host.querySelector('form [role="status"]')?.textContent;
const field = (key: string) => document.getElementById(`content-${key}`) as HTMLInputElement;
const named = (selector: string, text: string) =>
  [...host.querySelectorAll<HTMLElement>(selector)].find((e) => e.textContent === text)!;
const click = (text: string, selector = "button") =>
  act(async () => {
    named(selector, text).focus();
    named(selector, text).click();
  });
async function type(input: HTMLInputElement | HTMLTextAreaElement, value: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), "value")!.set!.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
/** jsdom moves through the history in later tasks, so wait for the outcome with until(). */
const traverse = (delta: number) => act(async () => window.history.go(delta));
/** Retries the check, letting queued history moves and renders run in between. */
const until = (check: () => void) =>
  vi.waitFor(
    async () => {
      await act(() => new Promise<void>((resolve) => setTimeout(resolve)));
      check();
    },
    { timeout: 3000 },
  );
async function pressSave(init: KeyboardEventInit = { ctrlKey: true }) {
  const event = new KeyboardEvent("keydown", { key: "s", bubbles: true, cancelable: true, ...init });
  await act(async () => void document.activeElement!.dispatchEvent(event));
  return event;
}
/** Whether closing the tab would ask. */
const asksOnClose = () => !window.dispatchEvent(new Event("beforeunload", { cancelable: true }));

describe("leaving with unsaved changes", () => {
  it.each([
    ["another type", "Projects", "nav a", "/admin/content/projects"],
    ["cancel", "取消", "button", LIST_PATH],
    ["the back link", "← 返回 People 列表", "a", LIST_PATH],
    ["logout", "登出", "button", "/admin/login"],
  ])("asks first: %s", async (_, label, selector, target) => {
    await open(EDIT_PATH);
    await type(field("name"), "[SAMPLE] edited");

    await click(label, selector);
    expect(dialog()!.open).toBe(true);
    expect(path()).toBe(EDIT_PATH);
    await click("繼續編輯");
    expect(dialog()).toBeNull();
    expect(path()).toBe(EDIT_PATH);
    expect(field("name").value).toBe("[SAMPLE] edited");

    await click(label, selector);
    await click("離開，不儲存");
    expect(path()).toBe(target);
    expect(dialog()).toBeNull();
    expect(writes).toEqual([]);
  });

  it("asks before the browser's Back", async () => {
    await open(LIST_PATH);
    await click("發布狀態", "nav a");
    await click("People", "nav a");
    await click("新增", "a");
    expect(heading()).toBe("新增 People");
    await type(field("name"), "[SAMPLE]");

    // The dialog can show before the browser is back on the edited page: wait for both.
    const asked = () => {
      expect(dialog()?.open).toBe(true);
      expect(path()).toBe(`${LIST_PATH}/new`);
    };

    await traverse(-2);
    await until(asked);
    await click("繼續編輯");
    expect(field("name").value).toBe("[SAMPLE]");

    await traverse(-2);
    await until(asked);
    await click("離開，不儲存");
    await until(() => {
      expect(path()).toBe("/admin/publishing");
      expect(heading()).toBe("發布狀態");
    });
    // Nothing is left behind that would block the next move.
    await traverse(1);
    await until(() => expect(heading()).toBe("People"));
    expect(dialog()).toBeNull();
  });

  it("asks before the tab closes, only while something is unsaved", async () => {
    await open(EDIT_PATH);
    expect(asksOnClose()).toBe(false);
    await type(field("name"), "[SAMPLE] edited");
    expect(asksOnClose()).toBe(true);
    await type(field("name"), "[SAMPLE]");
    expect(asksOnClose()).toBe(false);
  });

  it("does not ask when nothing was changed, or a field was filled and emptied again", async () => {
    await open(EDIT_PATH);
    await type(field("email"), "x");
    expect(status()).toBe("未儲存的變更");
    await type(field("email"), "");
    expect(status()).toBe("");
    await click("取消");
    expect(dialog()).toBeNull();
    expect(path()).toBe(LIST_PATH);
  });

  it("covers the news draft editor", async () => {
    await open("/admin/news-drafts/abc");
    await type(host.querySelector("main textarea")!, "[SAMPLE] edited");
    await click("← 返回新聞草稿列表", "a");
    expect(dialog()!.open).toBe(true);
    await click("繼續編輯");

    // Rejecting has its own confirmation, so it does not ask twice.
    await click("退回");
    expect(dialog()!.textContent).toContain("未儲存的變更也會遺失");
    await click("退回", "dialog button");
    expect(path()).toBe("/admin/news-drafts");
    expect(dialog()).toBeNull();
  });
});

describe("the save bar", () => {
  it("goes from unsaved to saving to saved with the time, then lets the page go", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-01-01T14:32:00+08:00") });
    await open(EDIT_PATH);
    expect(status()).toBe("");
    await type(field("name"), "[SAMPLE] edited");
    expect(status()).toBe("未儲存的變更");

    let respond!: (response: Response) => void;
    answerSave = () => new Promise((resolve) => (respond = resolve));
    await click("儲存草稿");
    expect(status()).toBe("儲存中…");
    await click("儲存草稿");
    expect(writes).toHaveLength(1);
    await act(async () => respond(Response.json(PERSON)));
    expect(status()).toBe("已儲存 14:32");
    expect(document.activeElement).toBe(named("button", "儲存草稿"));
    expect(path()).toBe(EDIT_PATH);
    expect(asksOnClose()).toBe(false);

    await click("取消");
    expect(dialog()).toBeNull();
    expect(path()).toBe(LIST_PATH);
  });

  it("still counts what was typed while a save was on its way", async () => {
    await open(EDIT_PATH);
    await type(field("name"), "[SAMPLE] one");
    let respond!: (response: Response) => void;
    answerSave = () => new Promise((resolve) => (respond = resolve));
    await click("儲存草稿");
    await type(field("name"), "[SAMPLE] two");
    await act(async () => respond(Response.json(PERSON)));
    expect(field("name").value).toBe("[SAMPLE] two");
    expect(status()).toBe("未儲存的變更");
  });

  it("reports a failure and keeps guarding the edits", async () => {
    await open(EDIT_PATH);
    await type(field("name"), "[SAMPLE] edited");
    answerSave = () => Response.json({ error: "Internal error" }, { status: 500 });
    await click("儲存草稿");
    expect(status()).toBe("儲存失敗");
    await click("取消");
    expect(dialog()!.open).toBe(true);
    await click("繼續編輯");
    await type(field("name"), "[SAMPLE] again");
    expect(status()).toBe("未儲存的變更");
  });

  it("moves a created item to its own URL, so the next save updates it", async () => {
    await open(LIST_PATH);
    await click("新增", "a");
    await type(field("person_id"), "sample");
    await type(field("name"), "[SAMPLE]");
    await click("儲存草稿");
    expect(dialog()).toBeNull();
    expect(path()).toBe(EDIT_PATH);
    expect(status()).toMatch(/^已儲存 \d\d:\d\d$/);
    await click("儲存草稿");
    expect(writes).toEqual(["POST /api/content/people/drafts", "PUT /api/content/people/drafts/abc"]);
    await traverse(-1);
    await until(() => expect(path()).toBe(LIST_PATH));
  });

  it("does not pull the user back when a create finishes after they left", async () => {
    await open(`${LIST_PATH}/new`);
    await type(field("person_id"), "sample");
    await type(field("name"), "[SAMPLE]");
    let respond!: (response: Response) => void;
    answerSave = () => new Promise((resolve) => (respond = resolve));
    await click("儲存草稿");
    await click("取消");
    await click("離開，不儲存");
    await act(async () => respond(Response.json(PERSON)));
    expect(path()).toBe(LIST_PATH);
  });

  it.each([{ ctrlKey: true }, { metaKey: true }])("saves on %o+S", async (modifier) => {
    await open(EDIT_PATH);
    await type(field("name"), "[SAMPLE] edited");
    field("name").focus();
    const event = await pressSave(modifier);
    expect(event.defaultPrevented).toBe(true);
    expect(writes).toEqual(["PUT /api/content/people/drafts/abc"]);
    expect(document.activeElement).toBe(field("name"));
  });

  it("ignores the shortcut while a dialog is open, and a held key", async () => {
    await open(EDIT_PATH);
    await pressSave({ ctrlKey: true, repeat: true });
    await type(field("name"), "[SAMPLE] edited");
    await click("取消");
    expect((await pressSave()).defaultPrevented).toBe(true);
    expect(writes).toEqual([]);
  });
});
