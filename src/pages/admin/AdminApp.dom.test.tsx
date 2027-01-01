// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AdminApp from "./AdminApp.tsx";

const TOKEN_KEY = "mrama-admin-session-token";
const NEWS_DRAFT = {
  id: "abc",
  week_label: "[SAMPLE]",
  title: "[SAMPLE]",
  status: "draft",
  content_md: "[SAMPLE]",
  sources: [],
  paper_intelligence: null,
  qa_report: null,
};
let root: Root;
let host: HTMLDivElement;
let router: ReturnType<typeof createMemoryRouter>;
let requests: string[];

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  requests = [];
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    const path = url.slice(url.indexOf("/api/"));
    requests.push(`${init?.method ?? "GET"} ${path}`);
    let body: unknown = {};
    if (path === "/api/login") body = { token: "test-token" };
    else if (path.endsWith("/drafts") || path === "/api/content/sync" || path === "/api/github/pulls") body = [];
    else if (path.startsWith("/api/audit")) body = { entries: [], page: 1, hasMore: false };
    else if (path.startsWith("/api/news/drafts/")) body = NEWS_DRAFT;
    return new Response(JSON.stringify(body));
  });
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  localStorage.clear();
  vi.unstubAllGlobals();
});

async function open(path: string) {
  router = createMemoryRouter([{ path: "/admin/*", element: <AdminApp /> }], { initialEntries: [path] });
  await act(async () => root.render(<RouterProvider router={router} />));
}
const heading = () => host.querySelector("h1")?.textContent;
const robots = () => document.querySelector('meta[name="robots"]')?.getAttribute("content");

async function signIn() {
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  await act(async () => {
    for (const input of host.querySelectorAll("input")) {
      setValue.call(input, "x");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    }
  });
  await act(async () => host.querySelector<HTMLButtonElement>('button[type="submit"]')!.click());
}

describe("AdminApp", () => {
  it.each(["/admin", "/admin/news-drafts", "/admin/content/people/new", "/admin/activity"])(
    "sends an anonymous visitor from %s to login and back",
    async (path) => {
      await open(path);
      expect(router.state.location.pathname).toBe("/admin/login");
      expect(robots()).toBe("noindex, nofollow");
      expect(requests).toEqual([]);

      await signIn();
      expect(router.state.location.pathname).toBe(path);
    },
  );

  it.each([
    ["/admin", "總覽", "總覽"],
    ["/admin/news-drafts", "新聞草稿", "新聞草稿"],
    ["/admin/news-drafts/abc", "審核新聞草稿", "審核 新聞草稿"],
    ["/admin/content/people", "People", "People"],
    ["/admin/content/people/new", "新增 People", "新增 People"],
    ["/admin/content/people/abc", "編輯 People", "編輯 People"],
    ["/admin/publishing", "發布狀態", "發布狀態"],
    ["/admin/activity", "活動紀錄", "活動紀錄"],
  ])("opens %s directly when signed in", async (path, h1, title) => {
    localStorage.setItem(TOKEN_KEY, "test-token");
    await open(path);
    expect(router.state.location.pathname).toBe(path);
    expect(heading()).toBe(h1);
    expect(document.title).toMatch(new RegExp(`^後台 — ${title} \\|`));
    expect(robots()).toBe("noindex, nofollow");
    expect([...host.querySelectorAll("header nav a")].every((a) => a.getAttribute("href")!.startsWith("/admin"))).toBe(true);
  });

  it.each(["/admin/nope", "/admin/content/nope", "/admin/content/nope/new"])("reports %s as not found", async (path) => {
    localStorage.setItem(TOKEN_KEY, "test-token");
    await open(path);
    expect(heading()).toBe("找不到這個後台頁面");
  });

  it.each([
    ["new", false],
    ["abc", true],
  ])("content/people/%s: slug read-only is %s, other fields stay editable", async (id, readOnly) => {
    localStorage.setItem(TOKEN_KEY, "test-token");
    await open(`/admin/content/people/${id}`);
    const [slug, name] = host.querySelectorAll<HTMLInputElement>('main input[type="text"]');
    expect(slug.readOnly).toBe(readOnly);
    expect(name.readOnly).toBe(false);
  });

  it("goes back and forward between screens, moving focus to the heading", async () => {
    localStorage.setItem(TOKEN_KEY, "test-token");
    await open("/admin/content/news");
    expect(document.activeElement).toBe(document.body);
    await act(async () => router.navigate("/admin/content/projects"));
    expect(requests[requests.length - 1]).toBe("GET /api/content/projects/drafts");
    expect(document.activeElement?.textContent).toBe("Projects");
    await act(async () => router.navigate(-1));
    expect(heading()).toBe("News");
    await act(async () => router.navigate(1));
    expect(heading()).toBe("Projects");
  });
});
