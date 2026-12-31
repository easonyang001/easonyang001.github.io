// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AdminApp from "./AdminApp.tsx";

type Row = { id: string; status: string; news_id: string; title: string; created_at: string; updated_at: string };

const row = (id: string, status: string, title: string, updated_at = "2026-12-20T03:00:00Z"): Row => ({
  id,
  status,
  news_id: `sample-${id}`,
  title: `[SAMPLE] ${title}`,
  created_at: "2026-01-01T00:00:00Z",
  updated_at,
});

let root: Root;
let host: HTMLDivElement;
let router: ReturnType<typeof createMemoryRouter>;
let rows: Row[];
let requests: string[];
/** Overrides the fake backend for a "METHOD /path-suffix". */
let overrides: Record<string, () => Response | Promise<Response>>;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  // jsdom does not implement modal dialogs.
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  rows = [row("one", "draft", "Alpha", "2026-12-20T17:00:00Z"), row("two", "published", "Beta"), row("three", "archived", "Gamma")];
  requests = [];
  overrides = {};
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    const path = url.slice(url.indexOf("/api/"));
    if (!path.startsWith("/api/content/")) return Response.json({});
    const request = `${init.method ?? "GET"} ${path.replace("/api/content/news/drafts", "")}`;
    requests.push(request);
    if (overrides[request]) return overrides[request]();
    const [, id, action] = path.replace("/api/content/news/drafts", "").split("/");
    if (init.method === "DELETE") rows = rows.filter((r) => r.id !== id);
    if (action === "archive") rows = rows.map((r) => (r.id === id ? { ...r, status: "archived" } : r));
    if (action === "publish") {
      rows = rows.map((r) => (r.id === id ? { ...r, status: "published" } : r));
      return Response.json({ prUrl: "https://example.test/pull/1" });
    }
    return init.method === "DELETE" ? new Response(null, { status: 204 }) : Response.json(rows);
  });
  localStorage.setItem("mrama-admin-session-token", "test-token");
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  localStorage.clear();
  vi.unstubAllGlobals();
});

async function open() {
  router = createMemoryRouter([{ path: "/admin/*", element: <AdminApp /> }], {
    initialEntries: ["/admin/content/news"],
  });
  await act(async () => root.render(<RouterProvider router={router} />));
}
const main = () => host.querySelector("#admin-main")!;
const titles = () => [...main().querySelectorAll("li > p")].map((p) => p.textContent!.replace("[SAMPLE] ", ""));
const status = () => main().querySelector('p[role="status"]')!.textContent;
const alert = () => main().querySelector('[role="alert"]')?.textContent;
const button = (label: string) => [...host.querySelectorAll("button")].find((b) => b.textContent === label)!;
const menuButton = (title: string) =>
  host.querySelector<HTMLButtonElement>(`button[aria-label="更多操作：[SAMPLE] ${title}"]`)!;
const menuItems = () => [...host.querySelectorAll('[role="menuitem"]')].map((i) => i.textContent);
const click = (element: HTMLElement) =>
  act(async () => {
    element.focus();
    element.click();
  });
const press = (key: string) =>
  act(async () => {
    document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
  });
async function choose(title: string, action: string) {
  await click(menuButton(title));
  await click(button(action));
}
const change = (selector: string, value: string) =>
  act(async () => {
    const control = main().querySelector<HTMLInputElement | HTMLSelectElement>(selector)!;
    const proto = control instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(control, value);
    control.dispatchEvent(new Event(control instanceof HTMLSelectElement ? "change" : "input", { bubbles: true }));
  });

describe("list", () => {
  it("shows title, slug, status and the Taiwan date it was last updated", async () => {
    await open();
    const first = main().querySelector("li")!;
    expect(first.textContent).toContain("[SAMPLE] Alpha");
    expect(first.textContent).toContain("sample-one");
    expect(first.textContent).toContain("草稿");
    expect(first.querySelector("time")!.textContent).toBe("2026-12-21");
    expect(first.querySelector("a")!.getAttribute("href")).toBe("/admin/content/news/one");
    expect(status()).toBe("共 3 項");
  });

  it("filters by title, slug and status, and can clear the filters", async () => {
    await open();
    await change('input[type="search"]', " bETa ");
    expect(titles()).toEqual(["Beta"]);
    expect(status()).toBe("顯示 1／3 項");
    await change('input[type="search"]', "sample-three");
    expect(titles()).toEqual(["Gamma"]);
    await change("select", "draft");
    expect(titles()).toEqual([]);
    expect(main().textContent).toContain("沒有符合條件的項目");
    await click(button("清除搜尋與篩選"));
    expect(titles()).toEqual(["Alpha", "Beta", "Gamma"]);
    expect(document.activeElement).toBe(main().querySelector('input[type="search"]'));
    await change("select", "published");
    expect(titles()).toEqual(["Beta"]);
  });

  it("says when it is loading and when there is nothing yet", async () => {
    let respond!: (response: Response) => void;
    overrides["GET "] = () => new Promise((resolve) => (respond = resolve));
    await open();
    expect(status()).toBe("載入中…");
    expect(main().querySelector('input[type="search"]')).toBeNull();
    await act(async () => respond(Response.json([])));
    expect(main().textContent).toContain("還沒有任何項目");
    expect(main().querySelectorAll('a[href="/admin/content/news/new"]')).toHaveLength(2);
  });

  it("shows a load error, and recovers on retry", async () => {
    overrides["GET "] = () => Response.json({ error: "Failed to load content" }, { status: 502 });
    await open();
    expect(alert()).toContain("無法載入內容");
    expect(main().textContent).not.toContain("還沒有任何項目");
    overrides = {};
    await click(button("重試"));
    expect(alert()).toBeUndefined();
    expect(titles()).toHaveLength(3);
  });
});

describe("row menu", () => {
  it("offers only what the status allows", async () => {
    await open();
    for (const [title, expected] of [
      ["Alpha", ["發布（開 PR）", "封存", "刪除"]],
      ["Beta", ["封存"]],
      ["Gamma", ["發布（開 PR）"]],
    ] as const) {
      await click(menuButton(title));
      expect(menuItems()).toEqual(expected);
      await press("Escape");
    }
  });

  it("works from the keyboard", async () => {
    await open();
    const trigger = menuButton("Alpha");
    trigger.focus();
    await press("ArrowDown");
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    expect(document.activeElement?.textContent).toBe("發布（開 PR）");
    await press("ArrowUp");
    expect(document.activeElement?.textContent).toBe("刪除");
    await press("ArrowDown");
    expect(document.activeElement?.textContent).toBe("發布（開 PR）");
    await press("End");
    expect(document.activeElement?.textContent).toBe("刪除");
    await press("Escape");
    expect(menuItems()).toEqual([]);
    expect(document.activeElement).toBe(trigger);
    // Moving on to another control closes it too.
    await press("ArrowUp");
    expect(document.activeElement?.textContent).toBe("刪除");
    await act(async () => menuButton("Beta").focus());
    expect(menuItems()).toEqual([]);
  });

  it("asks before deleting, and keeps focus on the page afterwards", async () => {
    await open();
    await choose("Alpha", "刪除");
    expect(host.querySelector("dialog")!.textContent).toContain("[SAMPLE] Alpha");
    await click(button("取消"));
    expect(document.activeElement).toBe(menuButton("Alpha"));
    expect(requests).toEqual(["GET "]);

    await choose("Alpha", "刪除");
    await click(button("刪除"));
    expect(requests).toEqual(["GET ", "DELETE /one", "GET "]);
    expect(titles()).toEqual(["Beta", "Gamma"]);
    expect(main().textContent).toContain("已刪除「[SAMPLE] Alpha」");
    expect(document.activeElement).toBe(main().querySelector('p[role="status"]'));
  });

  it("publishes and links the pull request, one action at a time", async () => {
    let respond!: (response: Response) => void;
    overrides["PATCH /one/publish"] = () => new Promise((resolve) => (respond = resolve));
    await open();
    await choose("Alpha", "發布（開 PR）");
    expect(status()).toBe("發布中…");
    await click(menuButton("Gamma"));
    expect(menuItems()).toEqual([]);
    await act(async () => respond(Response.json({ prUrl: "https://example.test/pull/1" })));
    expect(main().querySelector('a[href="https://example.test/pull/1"]')).not.toBeNull();
    expect(status()).toBe("共 3 項");
  });

  it("lists what a refused publish would have removed", async () => {
    overrides["PATCH /one/publish"] = () =>
      Response.json({ error: "發布後會從網站移除 1 筆現有內容，尚未發布", details: ["live-entry"] }, { status: 409 });
    await open();
    await choose("Alpha", "發布（開 PR）");
    expect(alert()).toContain("發布失敗");
    expect(alert()).toContain("live-entry");
    expect(titles()).toHaveLength(3);
  });

  it("archives", async () => {
    await open();
    await choose("Beta", "封存");
    expect(requests).toContain("PATCH /two/archive");
    expect(main().querySelectorAll("li")[1].textContent).toContain("已封存");
  });
});
