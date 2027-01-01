// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AdminApp from "./AdminApp.tsx";

const TOKEN_KEY = "mrama-admin-session-token";
const EDIT_PATH = "/admin/content/people/abc";
const DRAFT = { id: "abc", status: "draft", person_id: "sample", name: "[SAMPLE]" };

let root: Root;
let host: HTMLDivElement;
let router: ReturnType<typeof createMemoryRouter>;
/** The only token the fake backend accepts. */
let validToken: string;
let offline: boolean;
let requests: { method: string; path: string; token?: string; body?: string }[];

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  // jsdom does not implement modal dialogs.
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  validToken = "old";
  offline = false;
  requests = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    if (offline) throw new TypeError("Failed to fetch");
    const path = url.slice(url.indexOf("/api/"));
    const method = init.method ?? "GET";
    const body = init.body as string | undefined;
    if (path === "/api/login") {
      if (JSON.parse(body!).password !== "right") {
        return Response.json({ error: "Invalid username or password" }, { status: 401 });
      }
      validToken = "new";
      return Response.json({ token: "new" });
    }
    const token = (init.headers as Record<string, string>).Authorization?.replace("Bearer ", "");
    requests.push({ method, path, token, body });
    if (token !== validToken) return Response.json({ error: "Invalid or expired token" }, { status: 401 });
    if (path.startsWith("/api/audit")) return Response.json({ entries: [], page: 1, hasMore: false });
    return Response.json(/\/(drafts|sync|pulls)$/.test(path) ? [] : DRAFT);
  });
  localStorage.setItem(TOKEN_KEY, "old");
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
async function type(input: HTMLInputElement, value: string) {
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  await act(async () => {
    setValue.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
const dialog = () => host.querySelector("dialog");
const field = (name: string) => host.querySelector<HTMLInputElement>(`input[name="${name}"]`)!;
const button = (label: string) => [...host.querySelectorAll("button")].find((b) => b.textContent === label)!;
const click = (label: string) =>
  act(async () => {
    button(label).focus();
    button(label).click();
  });
/** The page's inputs, not the dialog's. */
const nameInput = () =>
  [...host.querySelectorAll<HTMLInputElement>("#admin-main input")].find((i) => /SAMPLE/.test(i.value))!;
const press = (key: string, shiftKey = false) =>
  act(async () => {
    document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key, shiftKey, bubbles: true, cancelable: true }));
  });
async function logIn(password: string) {
  await type(field("username"), "someone");
  await type(field("password"), password);
  await click("登入");
}

/** Types into the form, then saves with a session the backend no longer accepts. */
async function saveAfterExpiry() {
  await open(EDIT_PATH);
  await type(nameInput(), "[SAMPLE] edited");
  validToken = "none";
  await click("儲存草稿");
}

describe("a session that ends while editing", () => {
  it("asks for a login on top of the page and keeps the typed text", async () => {
    await saveAfterExpiry();
    expect(dialog()!.open).toBe(true);
    expect(document.getElementById(dialog()!.getAttribute("aria-labelledby")!)?.textContent).toBe(
      "工作階段已到期，請重新登入",
    );
    expect(document.activeElement).toBe(field("username"));
    expect(router.state.location.pathname).toBe(EDIT_PATH);
    expect(nameInput().value).toBe("[SAMPLE] edited");
  });

  it("keeps Tab inside the dialog", async () => {
    await saveAfterExpiry();
    await press("Tab", true);
    expect(document.activeElement).toBe(button("放棄未儲存的內容，回到登入頁"));
    await press("Tab");
    expect(document.activeElement).toBe(field("username"));
  });

  it("stays open after a wrong password", async () => {
    await saveAfterExpiry();
    await logIn("wrong");
    expect(dialog()!.querySelector('[role="alert"]')?.textContent).toBe("帳號或密碼錯誤");
    expect(document.activeElement).toBe(field("password"));
    expect(nameInput().value).toBe("[SAMPLE] edited");
  });

  it("closes after a login and sends the same save again", async () => {
    await saveAfterExpiry();
    await logIn("right");
    expect(dialog()).toBeNull();
    expect(localStorage.getItem(TOKEN_KEY)).toBe("new");
    const saves = requests.filter((r) => r.method === "PUT");
    expect(saves.map((r) => r.token)).toEqual(["old", "new"]);
    expect(saves[1].body).toBe(saves[0].body);
    expect(saves[1].body).toContain("[SAMPLE] edited");
    expect(router.state.location.pathname).toBe(EDIT_PATH);
    expect(host.querySelector('form [role="status"]')!.textContent).toContain("已儲存");
  });

  it("does not reload over the edits when the retried save fails", async () => {
    await saveAfterExpiry();
    const online = globalThis.fetch;
    vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) =>
      init.method === "PUT" ? Response.json({ error: "Internal error" }, { status: 500 }) : online(url, init),
    );
    await logIn("right");
    expect(dialog()).toBeNull();
    expect(router.state.location.pathname).toBe(EDIT_PATH);
    expect(host.textContent).toContain("後台服務發生錯誤");
    expect(nameInput().value).toBe("[SAMPLE] edited");
    expect(requests.filter((r) => r.method === "GET" && r.path.endsWith("/abc"))).toHaveLength(1);
  });

  it("closes on Esc without losing the text, returning focus to the page", async () => {
    await saveAfterExpiry();
    await press("Escape");
    expect(dialog()).toBeNull();
    expect(router.state.location.pathname).toBe(EDIT_PATH);
    expect(nameInput().value).toBe("[SAMPLE] edited");
    expect(host.querySelector("#admin-main")!.contains(document.activeElement)).toBe(true);
    // The next attempt asks again.
    await click("儲存草稿");
    expect(dialog()!.open).toBe(true);
  });

  it("can go to the login page, which explains why and returns afterwards", async () => {
    await saveAfterExpiry();
    await click("放棄未儲存的內容，回到登入頁");
    expect(router.state.location.pathname).toBe("/admin/login");
    expect(host.querySelector('[role="status"]')?.textContent).toBe("工作階段已到期，請重新登入");
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull();
    await logIn("right");
    expect(router.state.location.pathname).toBe(EDIT_PATH);
  });
});

describe("opening the admin with a stored session", () => {
  it("explains an expired one on the login page, but not a logout", async () => {
    validToken = "none";
    await open(EDIT_PATH);
    expect(router.state.location.pathname).toBe("/admin/login");
    expect(host.textContent).toContain("工作階段已到期，請重新登入");

    await logIn("right");
    await click("登出");
    expect(router.state.location.pathname).toBe("/admin/login");
    expect(host.textContent).not.toContain("工作階段已到期");
  });

  it("does not log out when the backend cannot be reached", async () => {
    offline = true;
    await open(EDIT_PATH);
    expect(router.state.location.pathname).toBe(EDIT_PATH);
    expect(host.querySelector('[role="alert"]')?.textContent).toContain("無法連線到後台服務");
    expect(localStorage.getItem(TOKEN_KEY)).toBe("old");

    await click("重試");
    expect(localStorage.getItem(TOKEN_KEY)).toBe("old");
    expect(document.activeElement).toBe(button("重試"));

    offline = false;
    await click("重試");
    expect(nameInput().value).toBe("[SAMPLE]");
  });
});

describe("time left", () => {
  const notice = () =>
    [...host.querySelectorAll('#admin-main [role="status"]')].find((e) => e.textContent!.includes("到期"))?.textContent;
  const tokenFor = (minutes: number) =>
    `h.${btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + minutes * 60 }))}.s`;

  it.each([
    [90, "工作階段剩餘 1 小時 30 分鐘", undefined],
    [10, "工作階段剩餘 10 分鐘", "工作階段將於 10 分鐘內到期，請先儲存"],
    [-1, "工作階段已到期", "工作階段已到期，下次儲存或載入時會請你重新登入"],
  ])("with %i minutes to go", async (minutes, sidebar, expected) => {
    validToken = tokenFor(minutes);
    localStorage.setItem(TOKEN_KEY, validToken);
    await open("/admin");
    expect(host.querySelector("header")!.textContent).toContain(sidebar);
    expect(notice()).toBe(expected);
  });

  it("shows the notice once the last 10 minutes begin", async () => {
    vi.useFakeTimers();
    try {
      validToken = tokenFor(11);
      localStorage.setItem(TOKEN_KEY, validToken);
      await open("/admin");
      expect(notice()).toBeUndefined();
      await act(async () => vi.advanceTimersByTime(75_000));
      expect(notice()).toBeDefined();
    } finally {
      vi.useRealTimers();
    }
  });
});
