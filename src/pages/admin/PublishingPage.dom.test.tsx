// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import AdminApp from "./AdminApp.tsx";

let root: Root;
let host: HTMLDivElement;
let respond: () => Response | Promise<Response>;
let pullRequests: number;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  pullRequests = 0;
  vi.stubGlobal("fetch", async (url: string) => {
    if (!url.endsWith("/api/github/pulls")) return Response.json({});
    pullRequests += 1;
    return respond();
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
    initialEntries: ["/admin/publishing"],
  });
  await act(async () => root.render(<RouterProvider router={router} />));
}
const status = () => host.querySelector("main [role=status]")!;
const rows = () => [...host.querySelectorAll("main ul > li")];
const refresh = async () => {
  const button = [...host.querySelectorAll("button")].find((b) => b.textContent === "重新整理")!;
  await act(async () => button.click());
};
const pull = {
  number: 12,
  title: "[SAMPLE] content: update news",
  url: "https://example.test/pull/12",
  branch: "content/news-1767000000000",
  createdAt: new Date().toISOString(),
};

it("lists open PRs with their state and a link, and always links to the deploy runs", async () => {
  respond = () => Response.json([pull]);
  await open();
  expect(status().textContent).toContain("1 個待合併");
  expect(rows()).toHaveLength(1);
  expect(rows()[0].textContent).toContain("等待自動合併");
  expect(rows()[0].querySelector("a")!.getAttribute("href")).toBe(pull.url);
  expect(host.querySelector('a[href$="/actions/workflows/deploy.yml"]')).not.toBeNull();
});

it("shows loading, then an empty state", async () => {
  let finish!: (response: Response) => void;
  respond = () => new Promise((resolve) => (finish = resolve));
  await open();
  expect(status().textContent).toBe("載入中…");
  await act(async () => finish(Response.json([])));
  expect(host.textContent).toContain("沒有待合併的 PR");
});

it("reports a failure, recovers on refresh, and keeps the list if a later refresh fails", async () => {
  const fail = () => Response.json({ error: "Failed to list pull requests" }, { status: 502 });
  respond = fail;
  await open();
  expect(host.querySelector("[role=alert]")!.textContent).toContain("無法載入待合併的 PR");
  expect(host.textContent).not.toContain("沒有待合併的 PR");

  respond = () => Response.json([pull]);
  await refresh();
  expect(host.querySelector("[role=alert]")).toBeNull();
  expect(rows()).toHaveLength(1);

  respond = fail;
  await refresh();
  expect(host.querySelector("[role=alert]")!.textContent).toContain("無法更新");
  expect(rows()).toHaveLength(1);
  expect(pullRequests).toBe(3);
  expect(document.activeElement).toBe(status());
});
