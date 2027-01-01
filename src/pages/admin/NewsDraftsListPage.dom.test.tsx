// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { NewsDraftListItem } from "../../lib/admin/newsDrafts.ts";
import AdminApp from "./AdminApp.tsx";

const draft = (id: string, overrides: Partial<NewsDraftListItem> = {}): NewsDraftListItem => ({
  id,
  week_label: "2026-W52",
  title: `[SAMPLE] ${id}`,
  status: "draft",
  created_at: "2026-12-21T17:00:00Z",
  reviewed_at: null,
  published_at: null,
  qa_status: "pass",
  pr_number: null,
  pr_url: null,
  ...overrides,
});

const ROWS = [
  draft("Flagged", { qa_status: "needs_review", created_at: "2026-12-22T01:00:00Z" }),
  draft("Clean"),
  draft("Live", {
    week_label: "2026-W51",
    status: "published",
    qa_status: "none",
    reviewed_at: "2026-12-15T01:00:00Z",
    published_at: "2026-12-15T01:00:00Z",
    pr_number: 12,
    pr_url: "https://example.test/pull/12",
  }),
  draft("Refused", { week_label: "2026-W50", status: "rejected", qa_status: "needs_review" }),
];

let root: Root;
let host: HTMLDivElement;
let respond: () => Response | Promise<Response>;
/** Answers to /status, by draft id. */
let statuses: Record<string, Partial<NewsDraftListItem>>;
let checks: string[];

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  respond = () => Response.json(ROWS);
  statuses = {};
  checks = [];
  vi.stubGlobal("fetch", async (url: string) => {
    if (url.endsWith("/api/news/drafts")) return respond();
    const id = /drafts\/(.+)\/status$/.exec(url)?.[1];
    if (!id) return Response.json({});
    checks.push(id);
    return statuses[id] ? Response.json(statuses[id]) : Response.json({ error: "Internal error" }, { status: 500 });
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
    initialEntries: ["/admin/news-drafts"],
  });
  await act(async () => root.render(<RouterProvider router={router} />));
}
const main = () => host.querySelector("#admin-main")!;
const rows = () => [...main().querySelectorAll("li")];
const titles = () => rows().map((li) => li.querySelector("p")!.textContent!.replace("[SAMPLE] ", ""));
const status = () => main().querySelector('p[role="status"]')!.textContent;
const selects = () => [...main().querySelectorAll("select")];
const button = (label: string) => [...main().querySelectorAll("button")].find((b) => b.textContent === label)!;
const choose = (select: HTMLSelectElement, value: string) =>
  act(async () => {
    select.value = value;
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });

describe("news draft list", () => {
  it("starts with the drafts awaiting review, with week, QA result and Taiwan date", async () => {
    await open();
    expect(titles()).toEqual(["Flagged", "Clean"]);
    expect(status()).toBe("顯示 2／4 份");
    const [flagged, clean] = rows();
    expect(flagged.textContent).toContain("2026-W52 · 同週第 2 份");
    expect(flagged.textContent).toContain("待審");
    expect(flagged.textContent).toContain("QA：需檢查");
    expect(flagged.querySelector("a")!.getAttribute("href")).toBe("/admin/news-drafts/Flagged");
    expect(clean.textContent).not.toContain("同週");
    expect(clean.textContent).toContain("QA：檢查通過");
    expect(clean.querySelector("time")!.textContent).toBe("2026-12-22");
  });

  it("filters by status and QA result together, and can show everything again", async () => {
    await open();
    const [statusSelect, qaSelect] = selects();
    await choose(qaSelect, "needs_review");
    expect(titles()).toEqual(["Flagged"]);
    await choose(statusSelect, "");
    expect(titles()).toEqual(["Flagged", "Refused"]);
    await choose(qaSelect, "none");
    expect(titles()).toEqual(["Live"]);
    await choose(statusSelect, "rejected");
    expect(main().textContent).toContain("沒有符合條件的草稿");
    await act(async () => button("顯示全部草稿").click());
    expect(titles()).toHaveLength(4);
    expect(status()).toBe("共 4 份");
    expect(document.activeElement).toBe(statusSelect);
  });

  it("links the pull request only when there is one", async () => {
    await open();
    await choose(selects()[0], "");
    const links = main().querySelectorAll('a[target="_blank"]');
    expect([...links].map((a) => [a.textContent, a.getAttribute("href")])).toEqual([
      ["PR #12", "https://example.test/pull/12"],
    ]);
  });

  it("checks the drafts being published, and shows what became of them", async () => {
    const pull = (pr_number: number) => ({ pr_number, pr_url: `https://example.test/pull/${pr_number}` });
    const approved = (id: string, number: number) => draft(id, { status: "approved", week_label: id, ...pull(number) });
    respond = () => Response.json([...ROWS, approved("Merged", 1), approved("Closed", 2), approved("Open", 3)]);
    statuses = {
      Merged: { status: "published", ...pull(1) },
      Closed: { status: "draft", ...pull(2) },
      Open: { status: "approved", ...pull(3) },
    };
    await open();
    await choose(selects()[0], "approved");
    expect(titles()).toEqual(["Merged", "Closed", "Open"]);
    expect(rows()[0].textContent).toContain("發布中");
    expect(rows()[0].querySelector('a[target="_blank"]')!.textContent).toBe("PR #1");
    expect(main().textContent).toContain("3 份草稿發布中");
    expect(checks).toEqual([]);

    await act(async () => button("重新檢查").click());
    expect(checks).toEqual(["Merged", "Closed", "Open"]);
    expect(main().textContent).toContain("檢查結果：1 份已發布、1 份的 PR 已關閉，回到待審、1 份尚未合併");
    expect(titles()).toEqual(["Open"]);
    await choose(selects()[0], "draft");
    expect(rows().pop()!.textContent).toContain("PR #2已關閉，未合併");

    await act(async () => document.dispatchEvent(new Event("visibilitychange")));
    expect(checks.slice(3)).toEqual(["Open"]);
  });

  it("keeps a draft as it was when checking it fails, and checks nothing when none is being published", async () => {
    await open();
    expect(button("重新檢查")).toBeUndefined();
    await act(async () => document.dispatchEvent(new Event("visibilitychange")));
    expect(checks).toEqual([]);

    act(() => root.unmount());
    root = createRoot(host);
    respond = () => Response.json([draft("Stuck", { status: "approved" })]);
    await open();
    await act(async () => button("重新檢查").click());
    expect(main().querySelector('[role="alert"]')!.textContent).toContain("無法檢查發布狀態");
    expect(button("重新檢查").disabled).toBe(false);
  });

  it("explains an empty list, whether or not reviewed drafts exist", async () => {
    respond = () => Response.json(ROWS.slice(2));
    await open();
    expect(main().textContent).toContain("目前沒有待審草稿");
    await act(async () => button("顯示全部草稿").click());
    expect(titles()).toEqual(["Live", "Refused"]);
  });

  it("says when it is loading and when nothing was ever generated", async () => {
    let resolve!: (response: Response) => void;
    respond = () => new Promise((r) => (resolve = r));
    await open();
    expect(status()).toBe("載入中…");
    await act(async () => resolve(Response.json([])));
    expect(main().textContent).toContain("目前沒有待審草稿");
    expect(selects()).toEqual([]);
    expect(button("顯示全部草稿")).toBeUndefined();
  });

  it("shows a load error, and recovers on retry", async () => {
    respond = () => Response.json({ error: "Failed to load news drafts" }, { status: 502 });
    await open();
    expect(main().querySelector('[role="alert"]')!.textContent).toContain("無法載入新聞草稿");
    expect(main().textContent).not.toContain("目前沒有待審草稿");
    respond = () => Response.json(ROWS);
    await act(async () => button("重試").click());
    expect(main().querySelector('[role="alert"]')).toBeNull();
    expect(titles()).toHaveLength(2);
  });

  it("still lists drafts from a backend that does not send the QA result yet", async () => {
    respond = () => Response.json(ROWS.map(({ qa_status: _qa, pr_url: _url, pr_number: _number, ...row }) => row));
    await open();
    expect(titles()).toEqual(["Flagged", "Clean"]);
  });
});
