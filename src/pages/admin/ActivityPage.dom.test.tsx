// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AuditEntry } from "../../lib/admin/audit.ts";
import AdminApp from "./AdminApp.tsx";

const entry = (id: string, overrides: Partial<AuditEntry> = {}): AuditEntry => ({
  id,
  at: "2026-12-31T17:05:00Z",
  actor: "tester",
  action: "update",
  entityType: "news",
  entityId: "row-1",
  result: "success",
  metadata: { status: 200, slug: "sample-entry" },
  ...overrides,
});
const page = (entries: AuditEntry[], number = 1, hasMore = false) =>
  Response.json({ entries, page: number, hasMore });

let root: Root;
let host: HTMLDivElement;
let asked: string[];
let respond: (query: URLSearchParams) => Response | Promise<Response>;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  asked = [];
  vi.stubGlobal("fetch", async (url: string) => {
    const [path, query] = url.split("?");
    if (!path.endsWith("/api/audit")) return Response.json({});
    asked.push(query);
    return respond(new URLSearchParams(query));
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
  const router = createMemoryRouter([{ path: "/admin/*", element: <AdminApp /> }], {
    initialEntries: ["/admin/activity"],
  });
  await act(async () => root.render(<RouterProvider router={router} />));
}
const main = () => host.querySelector("#admin-main")!;
const rows = () => [...main().querySelectorAll("li")];
const status = () => main().querySelector('p[role="status"]')!;
const button = (label: string) => [...main().querySelectorAll("button")].find((b) => b.textContent === label)!;
const click = (label: string) => act(async () => button(label).click());
const choose = (index: number, value: string) =>
  act(async () => {
    const select = main().querySelectorAll("select")[index];
    select.value = value;
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });

describe("activity log", () => {
  it("shows Taiwan time, actor, action, link and result", async () => {
    respond = () =>
      page([
        entry("edit", { metadata: { status: 200, slug: "sample-entry", fields: ["summary", "cover_image_url", "cover_image_path"] } }),
        entry("approve", { action: "approve", entityType: "news_draft", entityId: "d1", metadata: { status: 200, prNumber: 7 } }),
        entry("submit", { action: "submit", entityType: "people", entityId: null, metadata: { status: 200, outcome: "in_sync" } }),
        entry("deleted", { action: "delete" }),
        entry("login", { action: "login", actor: null, entityType: null, entityId: null, result: "failure", metadata: { status: 401 } }),
        entry("image", { action: "delete", entityType: "image", entityId: "news/a.png", metadata: { status: 204 } }),
        entry("future", { action: "restore", entityType: "course", metadata: { status: 200 } }),
      ]);
    await open();
    const [edit, approve, submit, deleted, login, image, future] = rows();
    const href = (row: Element) => row.querySelector("a")?.getAttribute("href");

    expect(edit.querySelector("time")!.textContent).toBe("2027-01-01 01:05");
    for (const text of ["tester", "修改", "News／sample-entry", "成功"]) expect(edit.textContent).toContain(text);
    expect(edit.textContent).toContain("變更欄位：摘要、封面圖");
    expect(edit.textContent).not.toContain("cover_image_path");
    expect(href(edit)).toBe("/admin/content/news/row-1");
    expect(approve.textContent).toContain("核准");
    expect([...approve.querySelectorAll("a")].map((a) => a.getAttribute("href"))).toEqual([
      "/admin/news-drafts/d1",
      expect.stringMatching(/\/pull\/7$/),
    ]);
    expect(submit.textContent).toContain("沒有需要送出的變更");
    expect(href(submit)).toBe("/admin/content/people");
    expect(href(deleted)).toBeUndefined();
    for (const text of ["登入", "未登入", "失敗", "HTTP 401"]) expect(login.textContent).toContain(text);
    expect(image.textContent).toContain("圖片 news/a.png");
    expect(href(image)).toBeUndefined();
    expect(future.textContent).toContain("restore");
    expect(href(future)).toBeUndefined();
    expect(main().querySelector("nav")).toBeNull();
  });

  it("pages through the log, and a filter starts again from page 1", async () => {
    respond = (query) => page([entry(query.get("page")!)], Number(query.get("page")), query.get("page") === "1");
    await open();
    expect(button("上一頁").disabled).toBe(true);
    await click("下一頁");
    expect(status().textContent).toBe("第 2 頁，1 筆");
    expect(document.activeElement).toBe(status());
    expect(button("下一頁").disabled).toBe(true);
    await choose(0, "approve");
    await choose(1, "news_draft");
    expect(asked).toEqual(["page=1", "page=2", "page=1&action=approve", "page=1&action=approve&type=news_draft"]);
  });

  it("explains an empty log, and an empty filter result that can be cleared", async () => {
    respond = () => page([]);
    await open();
    expect(main().textContent).toContain("還沒有任何活動紀錄");
    expect(button("清除篩選")).toBeUndefined();
    await choose(0, "reject");
    expect(main().textContent).toContain("沒有符合條件的紀錄");
    await click("清除篩選");
    expect(asked[asked.length - 1]).toBe("page=1");
    expect(document.activeElement).toBe(main().querySelector("select"));
  });

  it("shows a load error instead of old rows, and retries the same request", async () => {
    respond = () => page([entry("a")]);
    await open();
    respond = () => Response.json({ error: "無法載入活動紀錄，請稍後再試" }, { status: 502 });
    await choose(0, "login");
    expect(main().querySelector('[role="alert"]')!.textContent).toContain("無法載入活動紀錄，請稍後再試");
    expect(rows()).toEqual([]);
    respond = () => page([entry("b")]);
    await click("重試");
    expect(asked[asked.length - 1]).toBe("page=1&action=login");
    expect(main().querySelector('[role="alert"]')).toBeNull();
    expect(rows()).toHaveLength(1);
  });

  it("ignores a slow answer to an earlier filter", async () => {
    let answerFirst!: (response: Response) => void;
    respond = (query) =>
      query.has("action") ? page([entry("new", { action: "login" })]) : new Promise((resolve) => (answerFirst = resolve));
    await open();
    expect(status().textContent).toBe("載入中…");
    await choose(0, "login");
    await act(async () => answerFirst(page([entry("old"), entry("older")])));
    expect(rows()).toHaveLength(1);
    expect(rows()[0].textContent).toContain("登入");
  });
});
