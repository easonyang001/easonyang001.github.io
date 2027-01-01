// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AdminApp from "./AdminApp.tsx";

const DRAFTS = "/api/news/drafts";
const SYNC = "/api/content/sync";
const PULLS = "/api/github/pulls";
const AUDIT = "/api/audit?page=1";
const TYPES = ["news", "projects", "people", "publications"];

const draft = (id: string, overrides = {}) => ({
  id,
  week_label: "2026-W53",
  title: `[SAMPLE] ${id}`,
  status: "draft",
  created_at: "2026-12-28T01:00:00Z",
  reviewed_at: null,
  published_at: null,
  qa_status: "pass",
  pr_number: null,
  pr_url: null,
  ...overrides,
});
const syncOf = (type: string, state = "in_sync", pendingCount = 0) => ({
  type,
  state,
  added: [],
  changed: [],
  removed: [],
  pendingCount,
  pulls: [],
});
const pull = (number: number, branch: string, minutesAgo = 5) => ({
  number,
  title: `[SAMPLE] PR ${number}`,
  url: `https://example.com/${number}`,
  branch,
  createdAt: new Date(Date.now() - minutesAgo * 60_000).toISOString(),
});
const entry = (id: number) => ({
  id: String(id),
  at: "2026-12-31T17:05:00Z",
  actor: "tester",
  action: "update",
  entityType: "people",
  entityId: `row-${id}`,
  result: "success",
  metadata: { status: 200, slug: `sample-${id}` },
});

let root: Root;
let host: HTMLDivElement;
let asked: string[];
let responses: Record<string, () => Response | Promise<Response>>;
const fail = () => Response.json({ error: "Internal error" }, { status: 500 });

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  asked = [];
  responses = {
    [DRAFTS]: () => Response.json([]),
    [SYNC]: () => Response.json(TYPES.map((type) => syncOf(type))),
    [PULLS]: () => Response.json([]),
    [AUDIT]: () => Response.json({ entries: [], page: 1, hasMore: false }),
  };
  vi.stubGlobal("fetch", async (url: string) => {
    const path = url.slice(url.indexOf("/api/"));
    if (!responses[path]) return Response.json({});
    asked.push(path);
    return responses[path]();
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
  const router = createMemoryRouter([{ path: "/admin/*", element: <AdminApp /> }], { initialEntries: ["/admin"] });
  await act(async () => root.render(<RouterProvider router={router} />));
}
const panel = (id: string) => host.querySelector(`section[aria-labelledby="${id}"]`)!;
const rows = (id: string) => [...panel(id).querySelectorAll("li")];
const hrefs = (id: string) => rows(id).map((row) => row.querySelector("a")?.getAttribute("href"));
const alerts = (id: string) => [...panel(id).querySelectorAll('[role="alert"]')];
const retry = (id: string) => panel(id).querySelector<HTMLButtonElement>("button")!;

describe("OverviewPage", () => {
  it("lists what needs attention, each linking to its screen", async () => {
    responses[DRAFTS] = () =>
      Response.json([draft("ok"), draft("check", { qa_status: "needs_review" }), draft("done", { status: "published" })]);
    responses[SYNC] = () =>
      Response.json([syncOf("news", "pr_open", 1), syncOf("projects", "pending_changes", 2), syncOf("people")]);
    responses[PULLS] = () =>
      Response.json([pull(1, "content/news-1"), pull(2, "content/projects-2"), pull(3, "digest/2026-W53", 120)]);
    await open();

    const expected = [
      ["[SAMPLE] check", "需檢查", "/admin/news-drafts/check"],
      ["[SAMPLE] ok", "檢查通過", "/admin/news-drafts/ok"],
      ["Projects 有 2 項變更尚未送出", "尚未送出", "/admin/publishing"],
      ["[SAMPLE] PR 3", "未自動合併", "/admin/publishing"],
      ["[SAMPLE] PR 2", "需人工合併", "/admin/publishing"],
      ["[SAMPLE] PR 1", "等待自動合併", "/admin/publishing"],
    ];
    expect(rows("tasks")).toHaveLength(expected.length);
    expected.forEach(([title, badge], index) => {
      expect(rows("tasks")[index].textContent).toContain(title);
      expect(rows("tasks")[index].textContent).toContain(badge);
    });
    expect(hrefs("tasks")).toEqual(expected.map(([, , href]) => href));
    expect(asked.filter((path) => path === SYNC)).toHaveLength(1);
  });

  it("cuts a long list and links to the rest", async () => {
    responses[DRAFTS] = () => Response.json(Array.from({ length: 7 }, (_, index) => draft(`d${index}`)));
    await open();
    expect(rows("tasks")).toHaveLength(6);
    expect(rows("tasks")[5].textContent).toBe("還有 2 份待審草稿");
    expect(hrefs("tasks")[5]).toBe("/admin/news-drafts");
  });

  it("shows each type's sync state and the five latest activities", async () => {
    responses[AUDIT] = () =>
      Response.json({ entries: Array.from({ length: 8 }, (_, index) => entry(index)), page: 1, hasMore: true });
    await open();
    expect(hrefs("publishing")).toEqual(TYPES.map((type) => `/admin/content/${type}`));
    expect(rows("publishing")[0].textContent).toBe("News已同步");
    expect(rows("activity")).toHaveLength(5);
    expect(hrefs("activity")[0]).toBe("/admin/content/people/row-0");
    expect(panel("activity").querySelector('a[href="/admin/activity"]')).not.toBeNull();
  });

  it("says so when there is nothing to do", async () => {
    await open();
    expect(panel("tasks").textContent).toContain("目前沒有待處理事項");
    expect(panel("activity").textContent).toContain("還沒有任何活動紀錄");
    expect(host.querySelectorAll('[role="alert"]')).toHaveLength(0);
  });

  it("does not claim there is nothing to do while a request is open", async () => {
    responses[PULLS] = () => new Promise(() => {});
    await open();
    expect(panel("tasks").textContent).toContain("載入中…");
    expect(panel("tasks").textContent).not.toContain("目前沒有待處理事項");
    expect(rows("publishing")).toHaveLength(4);
  });

  it("keeps the rest when one request fails, and retries only that one", async () => {
    responses[DRAFTS] = () => Response.json([draft("ok")]);
    responses[PULLS] = fail;
    await open();
    expect(alerts("tasks")).toHaveLength(1);
    expect(alerts("tasks")[0].textContent).toContain("無法載入待合併的 PR");
    expect(rows("tasks")).toHaveLength(1);
    expect(alerts("publishing")).toHaveLength(0);
    expect(alerts("activity")).toHaveLength(0);

    asked = [];
    responses[PULLS] = () => Response.json([pull(2, "content/people-2")]);
    await act(async () => retry("tasks").click());
    expect(asked).toEqual([PULLS]);
    expect(alerts("tasks")).toHaveLength(0);
    expect(rows("tasks")).toHaveLength(2);
    expect(panel("tasks").contains(document.activeElement)).toBe(true);
  });

  it("does not claim there is nothing to do when a source failed", async () => {
    responses[SYNC] = fail;
    await open();
    expect(alerts("tasks")).toHaveLength(1);
    expect(panel("tasks").textContent).not.toContain("目前沒有待處理事項");
    expect(alerts("publishing")).toHaveLength(1);
  });

  it("reports a failed activity list in its own panel", async () => {
    responses[AUDIT] = fail;
    await open();
    expect(alerts("activity")).toHaveLength(1);
    expect(panel("tasks").textContent).toContain("目前沒有待處理事項");
    responses[AUDIT] = () => Response.json({ entries: [entry(1)], page: 1, hasMore: false });
    await act(async () => retry("activity").click());
    expect(rows("activity")).toHaveLength(1);
  });
});
