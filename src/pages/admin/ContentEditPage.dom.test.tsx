// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
// Loaded here so the form's lazy import resolves at once.
import "../../components/admin/RichTextEditor.tsx";
import { CONTENT_TYPES } from "../../lib/admin/contentFields.ts";
import AdminApp from "./AdminApp.tsx";

const PUBLICATION = {
  id: "abc",
  status: "draft",
  pub_id: "sample-paper",
  title: "[SAMPLE] Paper",
  authors: ["Sample Author"],
  year: 2026,
  venue: null,
  pub_type: "Preprint",
  pub_status: "Preprint",
  abstract: null,
  keywords: [],
  research_areas: [],
  pdf_url: null,
  doi: null,
  code_url: null,
  bibtex: null,
};

let root: Root;
let host: HTMLDivElement;
let router: ReturnType<typeof createMemoryRouter>;
let record: Record<string, unknown>;
let writes: { request: string; body: Record<string, unknown> }[];
let saveResponse: () => Response;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  record = PUBLICATION;
  writes = [];
  saveResponse = () => Response.json({ id: "abc" });
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    const path = url.slice(url.indexOf("/api/"));
    if (init.method === "POST" || init.method === "PUT" || init.method === "DELETE") {
      writes.push({ request: `${init.method} ${path}`, body: init.body ? JSON.parse(init.body as string) : {} });
      return saveResponse();
    }
    return Response.json(path.endsWith("/drafts") ? [] : record);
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

async function open(path: string) {
  router = createMemoryRouter([{ path: "/admin/*", element: <AdminApp /> }], {
    initialEntries: [`/admin/content/${path}`],
  });
  await act(async () => root.render(<RouterProvider router={router} />));
}
const control = (key: string) => document.getElementById(`content-${key}`) as HTMLInputElement;
const button = (label: string) => [...host.querySelectorAll("button")].find((b) => b.textContent === label)!;
const click = (label: string) => act(async () => button(label).click());
const alerts = () => [...host.querySelectorAll('#admin-main [role="alert"]')].map((a) => a.textContent);
const describedBy = (key: string) =>
  (control(key).getAttribute("aria-describedby") ?? "")
    .split(" ")
    .map((id) => document.getElementById(id)?.textContent)
    .join(" ");
async function type(key: string, value: string) {
  const input = control(key);
  await act(async () => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), "value")!.set!.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
const press = (element: HTMLElement, key: string, init: KeyboardEventInit = {}) =>
  act(async () => {
    element.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...init }));
  });

describe("ContentEditPage", () => {
  it.each(CONTENT_TYPES)("shows every $key field once, in three sections, all labelled", async ({ key, fields }) => {
    await open(`${key}/new`);
    // The rich text editor is loaded on demand.
    await act(() => vi.waitFor(() => expect(fields.every((f) => control(f.key))).toBe(true)));
    expect([...host.querySelectorAll("form h2")].map((h) => h.textContent)).toEqual(["基本", "內文", "關聯與連結"]);
    const shown = [...host.querySelectorAll('form [id^="content-"]')].filter((e) =>
      fields.some((f) => e.id === `content-${f.key}`),
    );
    expect(shown.map((e) => e.id)).toEqual(fields.map((f) => `content-${f.key}`));
    for (const field of fields) {
      const element = control(field.key);
      const name =
        element.labels?.[0]?.textContent ?? document.getElementById(element.getAttribute("aria-labelledby")!.split(" ")[0])!.textContent;
      expect(name).toContain(field.label);
    }
  });

  it("reports invalid fields without a request and focuses the first", async () => {
    await open("publications/new");
    await type("year", "");
    await type("doi", "None");
    await click("儲存草稿");
    expect(writes).toEqual([]);
    expect(document.activeElement).toBe(control("pub_id"));
    expect(describedBy("pub_id")).toContain("此欄位為必填");
    expect(describedBy("year")).toContain("此欄位為必填");
    expect(describedBy("doi")).toContain("https://");
    expect([...host.querySelectorAll('[aria-invalid="true"]')].map((e) => e.id)).toEqual(
      ["pub_id", "title", "year", "doi"].map((k) => `content-${k}`),
    );
    expect(alerts()).toEqual(["有 4 個欄位需要修正，尚未儲存"]);

    await type("doi", "");
    expect(control("doi").getAttribute("aria-invalid")).not.toBe("true");
    expect(alerts()).toEqual(["有 3 個欄位需要修正，尚未儲存"]);
  });

  it("creates an item with the typed values", async () => {
    await open("publications/new");
    await type("pub_id", "Sample Paper");
    await type("title", "[SAMPLE] Paper");
    expect(describedBy("title")).toContain("範例內容，發布前請確認");
    await type("year", "2025");
    await type("authors", "Author One");
    await press(control("authors"), "Enter", { isComposing: true });
    expect(button("儲存草稿")).toBeDefined();
    expect(host.querySelector('[aria-label="移除 Author One"]')).toBeNull();
    await press(control("authors"), "Enter");
    await click("儲存草稿");
    expect(writes).toEqual([
      {
        request: "POST /api/content/publications/drafts",
        body: {
          pub_id: "sample-paper",
          title: "[SAMPLE] Paper",
          authors: ["Author One"],
          year: 2025,
          venue: null,
          pub_type: "Journal Article",
          pub_status: "Published",
          abstract: null,
          keywords: [],
          research_areas: [],
          pdf_url: null,
          doi: null,
          code_url: null,
          bibtex: null,
        },
      },
    ]);
    expect(router.state.location.pathname).toBe("/admin/content/publications/abc");
  });

  it("updates an item, keeping its slug read-only", async () => {
    await open("publications/abc");
    expect(control("pub_id").readOnly).toBe(true);
    await type("venue", "[SAMPLE] venue");
    await click("儲存草稿");
    expect(writes).toEqual([
      { request: "PUT /api/content/publications/drafts/abc", body: { ...PUBLICATION, venue: "[SAMPLE] venue" } },
    ]);
  });

  it("offers no suggestions for DOI and venue", async () => {
    await open("publications/new");
    for (const key of ["doi", "venue"]) {
      expect(control(key).value).toBe("");
      expect(control(key).autocomplete).toBe("off");
      expect(control(key).placeholder).toBe("");
      expect(control(key).hasAttribute("list")).toBe(false);
    }
  });

  it("puts the backend's messages on their fields and keeps the form", async () => {
    await open("publications/abc");
    await type("title", "[SAMPLE] edited");
    saveResponse = () =>
      Response.json(
        {
          error: "Invalid content",
          details: ["doi must be an https:// URL or a path starting with /", "year must be an integer from 1900 to 2100"],
        },
        { status: 400 },
      );
    await click("儲存草稿");
    expect(document.activeElement).toBe(control("year"));
    expect(describedBy("year")).toContain("必須是 1900 到 2100 之間的整數");
    expect(describedBy("doi")).toContain("必須是 https:// 開頭的網址");
    expect(alerts()).toEqual(["有 2 個欄位需要修正，尚未儲存"]);
    expect(control("title").value).toBe("[SAMPLE] edited");
    expect(router.state.location.pathname).toBe("/admin/content/publications/abc");
  });

  it("puts a duplicate slug on the slug field", async () => {
    await open("people/new");
    await type("person_id", "sample");
    await type("name", "[SAMPLE]");
    saveResponse = () => Response.json({ error: "person_id already exists" }, { status: 409 });
    await click("儲存草稿");
    expect(document.activeElement).toBe(control("person_id"));
    expect(describedBy("person_id")).toContain("已經有相同的值");
  });

  it("shows failures that belong to no field, then saves on the next attempt", async () => {
    await open("publications/abc");
    saveResponse = () =>
      Response.json({ error: "Invalid content", details: ["something else", "title is required"] }, { status: 400 });
    await click("儲存草稿");
    expect(alerts()).toEqual(["有 1 個欄位需要修正，尚未儲存", "內容未通過檢查something else"]);
    expect(describedBy("title")).toContain("必填");

    saveResponse = () => Response.json({ error: "Failed to update content" }, { status: 502 });
    await click("儲存草稿");
    expect(alerts()).toEqual(["無法儲存內容，請稍後再試"]);

    saveResponse = () => Response.json({});
    await click("儲存草稿");
    expect(alerts()).toEqual([]);
    expect(host.querySelector('form [role="status"]')!.textContent).toContain("已儲存");
  });

  it("shows a stored value outside the list instead of the first option", async () => {
    record = { ...PUBLICATION, pub_status: null };
    await open("publications/abc");
    expect((control("pub_status") as unknown as HTMLSelectElement).selectedOptions[0].textContent).toBe("請選擇");
    await click("儲存草稿");
    expect(writes).toEqual([]);
    expect(describedBy("pub_status")).toContain("請從清單中選擇一個選項");
  });

  it("removes a stored image only through its button, clearing both columns", async () => {
    record = {
      id: "abc",
      status: "draft",
      person_id: "sample",
      name: "[SAMPLE]",
      avatar_url: "file:///sample.png",
      avatar_path: "people/sample.png",
    };
    await open("people/abc");
    await click("儲存草稿");
    expect(document.activeElement).toBe(control("avatar_url"));
    expect(describedBy("avatar_url")).toContain("https://");

    await act(async () => document.getElementById("content-avatar_url-label")!.click());
    expect(control("avatar_url").textContent).toBe("移除圖片");
    await click("移除圖片");
    expect(control("avatar_url").textContent).toBe("上傳圖片");
    expect(document.activeElement).toBe(control("avatar_url"));
    await click("儲存草稿");
    expect(writes[0].body).toMatchObject({ avatar_url: null, avatar_path: null });
  });

  it.each(["mrama-weekly-brief-v1", "mrama-deep-dive-v1"])("keeps the content of a %s entry read-only", async (format) => {
    const content = JSON.stringify({ format, contentType: "html", translations: {} });
    record = {
      id: "abc",
      status: "published",
      news_id: "sample",
      date: "2026-01-01",
      category: "Research Update",
      title: "[SAMPLE]",
      summary: "[SAMPLE]",
      content,
    };
    await open("news/abc");
    expect(control("content").tagName).toBe("TEXTAREA");
    expect(control("content").readOnly).toBe(true);
    expect(control("content").value).toBe(content);
    expect(describedBy("content")).toBe("此條目由新聞草稿產生，請到新聞草稿頁編輯");
    expect(document.querySelector("#content-content-hint a")!.getAttribute("href")).toBe("/admin/news-drafts");

    await type("title", "[SAMPLE] edited");
    await click("儲存草稿");
    expect(writes[0].body).toEqual({ ...record, title: "[SAMPLE] edited" });
  });

  it("links the rich text editor to its label and error", async () => {
    await open("news/new");
    await act(() => vi.waitFor(() => expect(control("content")).not.toBeNull()));
    expect(control("content").getAttribute("role")).toBe("textbox");
    await type("news_id", "sample");
    await type("title", "[SAMPLE]");
    await type("summary", "[SAMPLE]");
    saveResponse = () => Response.json({ error: "Invalid content", details: ["content must be a string"] }, { status: 400 });
    await click("儲存草稿");
    expect(control("content").getAttribute("aria-invalid")).toBe("true");
    expect(describedBy("content")).toContain("必須是文字");
    expect(document.activeElement).toBe(control("content"));
  });
});
