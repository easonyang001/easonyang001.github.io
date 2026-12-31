// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AdminApp from "./AdminApp.tsx";

const PR_URL = "https://example.test/pull/1";
const DRAFT = {
  id: "abc",
  week_label: "2026-W01",
  title: "[SAMPLE] Brief",
  content_md: "[SAMPLE] text",
  status: "draft",
  sources: [],
  qa_report: null,
  paper_intelligence: null,
};

let root: Root;
let host: HTMLDivElement;
let approvals: number;
/** Answers the approve request that is in flight. */
let answerApproval: (response: Response) => void;
let failReload: boolean;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  approvals = 0;
  failReload = false;
  vi.stubGlobal("fetch", async (url: string) => {
    if (url.endsWith("/approve")) {
      approvals += 1;
      return new Promise<Response>((resolve) => (answerApproval = resolve));
    }
    if (approvals > 0 && failReload) return Response.json({ error: "Internal error" }, { status: 500 });
    return Response.json(DRAFT);
  });
  localStorage.setItem("mrama-admin-session-token", "token");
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
    initialEntries: ["/admin/news-drafts/abc"],
  });
  await act(async () => root.render(<RouterProvider router={router} />));
}
const button = (label: string) => [...host.querySelectorAll("button")].find((b) => b.textContent === label);
const approveButton = () => button("Approve & Publish")!;

describe("approving a news draft", () => {
  it("sends one request for two clicks before the page re-renders", async () => {
    await open();
    await act(async () => {
      approveButton().click();
      approveButton().click();
    });
    expect(approvals).toBe(1);
  });

  it("disables the button while in flight and allows a retry after a failure", async () => {
    await open();
    await act(async () => approveButton().click());
    const busy = button("處理中…")!;
    expect(busy.disabled).toBe(true);
    await act(async () => busy.click());
    expect(approvals).toBe(1);

    await act(async () => answerApproval(Response.json({ error: "Internal error" }, { status: 500 })));
    expect(approveButton().disabled).toBe(false);
    await act(async () => approveButton().click());
    expect(approvals).toBe(2);
  });

  it("stays disabled once the PR is open, even if reloading the draft fails", async () => {
    failReload = true;
    await open();
    await act(async () => approveButton().click());
    await act(async () => answerApproval(Response.json({ prUrl: PR_URL })));
    expect(host.querySelector(`a[href="${PR_URL}"]`)).not.toBeNull();
    expect(approveButton().disabled).toBe(true);
  });
});
