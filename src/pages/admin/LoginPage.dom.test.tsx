// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AdminApp from "./AdminApp.tsx";

const fetchMock = vi.fn<typeof fetch>();
let root: Root;
let host: HTMLDivElement;

beforeEach(async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("fetch", fetchMock);
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  const router = createMemoryRouter([{ path: "/admin/*", element: <AdminApp /> }], {
    initialEntries: ["/admin/login"],
  });
  await act(async () => root.render(<RouterProvider router={router} />));
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  localStorage.clear();
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

const field = (name: string) => host.querySelector<HTMLInputElement>(`input[name="${name}"]`)!;
const submitButton = () => host.querySelector<HTMLButtonElement>('button[type="submit"]')!;
const alertText = () => host.querySelector('[role="alert"]')?.textContent;

async function fill(name: string, value: string) {
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  await act(async () => {
    setValue.call(field(name), value);
    field(name).dispatchEvent(new Event("input", { bubbles: true }));
  });
}
const submit = () => act(async () => submitButton().click());
async function signIn() {
  await fill("username", "[SAMPLE]");
  await fill("password", "[SAMPLE]");
  await submit();
}

describe("LoginPage", () => {
  it("labels both inputs and focuses the username", () => {
    for (const [name, label] of [["username", "帳號"], ["password", "密碼"]]) {
      expect(host.querySelector(`label[for="${field(name).id}"]`)?.textContent).toBe(label);
    }
    expect(document.activeElement).toBe(field("username"));
  });

  it.each<[string, () => Promise<Response>, string]>([
    [
      "wrong credentials",
      async () => Response.json({ error: "Invalid username or password" }, { status: 401 }),
      "帳號或密碼錯誤",
    ],
    [
      "a rate limit",
      async () => Response.json({ error: "Too many login attempts. Try again later." }, { status: 429 }),
      "嘗試次數過多，請 15 分鐘後再試",
    ],
    [
      "a rate limit with Retry-After",
      async () => new Response("{}", { status: 429, headers: { "Retry-After": "430" } }),
      "嘗試次數過多，請 8 分鐘後再試",
    ],
    [
      "a rate limit about to end",
      async () => new Response("{}", { status: 429, headers: { "Retry-After": "20" } }),
      "嘗試次數過多，請 20 秒後再試",
    ],
    ["no connection", () => Promise.reject(new TypeError("Failed to fetch")), "無法連線到後台服務，請檢查網路後再試"],
    [
      "a server error",
      async () => Response.json({ error: "Internal error" }, { status: 500 }),
      "後台服務發生錯誤，請稍後再試",
    ],
  ])("explains %s", async (_name, response, message) => {
    fetchMock.mockImplementationOnce(response);
    await signIn();
    expect(alertText()).toBe(message);
    expect(submitButton().disabled).toBe(false);
    expect(document.activeElement).toBe(message === "帳號或密碼錯誤" ? field("password") : submitButton());
    expect(localStorage).toHaveLength(0);
  });

  it("sends one request while busy", async () => {
    let finish!: (response: Response) => void;
    fetchMock.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
    await signIn();
    expect(submitButton().textContent).toBe("登入中…");
    expect(submitButton().disabled).toBe(true);

    await submit();
    await act(async () => host.querySelector("form")!.requestSubmit());
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await act(async () => finish(Response.json({ error: "Internal error" }, { status: 500 })));
  });

  it("points out empty fields without a request", async () => {
    await fill("username", "[SAMPLE]");
    await submit();
    expect(field("password").getAttribute("aria-invalid")).toBe("true");
    expect(host.textContent).toContain("請輸入密碼");
    expect(host.textContent).not.toContain("請輸入帳號");
    expect(document.activeElement).toBe(field("password"));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("can show the password", async () => {
    const toggle = host.querySelector<HTMLButtonElement>('button[aria-label="顯示密碼"]')!;
    await act(async () => toggle.click());
    expect(field("password").type).toBe("text");
    expect(toggle.getAttribute("aria-label")).toBe("隱藏密碼");
  });
});
