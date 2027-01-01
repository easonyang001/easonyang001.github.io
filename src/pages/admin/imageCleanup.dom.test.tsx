// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AdminApp from "./AdminApp.tsx";

const STORED = "people/1700000000000-stored.png";
const upload = (n: number) => `people/170000000000${n}-new.png`;
const urlOf = (path: string) => `https://storage.example/${path}`;
const SAVE = "PUT /api/content/people/drafts/abc";
const removal = (path: string) => `DELETE /api/images/${path}`;

let root: Root;
let host: HTMLDivElement;
let person: Record<string, unknown>;
/** Saves and image deletions, in the order they were requested. */
let writes: string[];
let uploads: number;
let answerSave: () => Response | Promise<Response>;
let finishUpload: (() => void) | null;
let holdUploads: boolean;

class FakeUpload {
  status = 200;
  upload = {};
  onload = () => {};
  open() {}
  setRequestHeader() {}
  send() {
    if (holdUploads) finishUpload = () => this.onload();
    else this.onload();
  }
}

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  // jsdom does not implement modal dialogs.
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  person = {
    id: "abc",
    status: "draft",
    person_id: "sample",
    name: "[SAMPLE]",
    avatar_url: urlOf(STORED),
    avatar_path: STORED,
  };
  writes = [];
  uploads = 0;
  holdUploads = false;
  finishUpload = null;
  answerSave = () => Response.json(person);
  vi.stubGlobal("XMLHttpRequest", FakeUpload);
  vi.stubGlobal("fetch", async (url: string, { method = "GET" }: RequestInit = {}) => {
    const path = url.slice(url.indexOf("/api/"));
    if (path === "/api/images/upload-url") {
      const stored = upload(++uploads);
      return Response.json({ uploadUrl: "https://storage.example/signed", publicUrl: urlOf(stored), path: stored });
    }
    if (method !== "GET") {
      writes.push(`${method} ${path}`);
      return method === "DELETE" ? new Response(null, { status: 204 }) : answerSave();
    }
    return Response.json(path.endsWith("/drafts") || path.endsWith("/sync") ? [] : person);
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

async function open(id = "abc") {
  const router = createMemoryRouter([{ path: "/admin/*", element: <AdminApp /> }], {
    initialEntries: [`/admin/content/people/${id}`],
  });
  await act(async () => root.render(<RouterProvider router={router} />));
}
const click = (label: string) =>
  act(async () => [...host.querySelectorAll("button")].find((b) => b.textContent === label)!.click());
async function chooseFile() {
  const input = host.querySelector<HTMLInputElement>('input[type="file"]')!;
  Object.defineProperty(input, "files", {
    configurable: true,
    value: [new File(["x"], "new.png", { type: "image/png" })],
  });
  await act(async () => void input.dispatchEvent(new Event("change", { bubbles: true })));
}
async function type(key: string, value: string) {
  const input = document.getElementById(`content-${key}`)!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), "value")!.set!.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
async function leave() {
  await click("取消");
  if (host.querySelector("dialog")) await click("離開，不儲存");
  expect(host.querySelector("form")).toBeNull();
}

describe("image files of an edited item", () => {
  it("remove + cancel keeps the stored image", async () => {
    await open();
    await click("移除圖片");
    await leave();
    expect(writes).toEqual([]);
  });

  it("remove + save deletes the stored image, after the save", async () => {
    await open();
    await click("移除圖片");
    expect(writes).toEqual([]);
    let respond!: (response: Response) => void;
    answerSave = () => new Promise((resolve) => (respond = resolve));
    await click("儲存草稿");
    expect(writes).toEqual([SAVE]);
    await act(async () => respond(Response.json(person)));
    expect(writes).toEqual([SAVE, removal(STORED)]);
    await leave();
    expect(writes).toHaveLength(2);
  });

  it("upload + cancel deletes only the new upload", async () => {
    await open();
    await click("移除圖片");
    await chooseFile();
    await leave();
    expect(writes).toEqual([removal(upload(1))]);
  });

  it("upload + save keeps the last upload and deletes the earlier ones", async () => {
    await open();
    await click("移除圖片");
    await chooseFile();
    await click("移除圖片");
    await chooseFile();
    await click("儲存草稿");
    expect(writes).toEqual([SAVE, removal(upload(1)), removal(STORED)]);
    await leave();
    expect(writes).toHaveLength(3);
  });

  it("does the same for a new item, which moves to its own URL", async () => {
    await open("new");
    await type("person_id", "sample");
    await type("name", "[SAMPLE]");
    await chooseFile();
    await click("移除圖片");
    await chooseFile();
    await click("儲存草稿");
    expect(writes).toEqual(["POST /api/content/people/drafts", removal(upload(1))]);
  });

  it("deletes nothing when a save is refused, then the upload on leaving", async () => {
    await open();
    await click("移除圖片");
    await chooseFile();
    answerSave = () => Response.json({ error: "Not found" }, { status: 404 });
    await click("儲存草稿");
    expect(writes).toEqual([SAVE]);
    await leave();
    expect(writes).toEqual([SAVE, removal(upload(1))]);
  });

  it("keeps an upload that may have been saved although the save failed", async () => {
    await open();
    await click("移除圖片");
    await chooseFile();
    answerSave = () => Promise.reject(new TypeError("Failed to fetch"));
    await click("儲存草稿");
    await leave();
    expect(writes).toEqual([SAVE]);
  });

  it("keeps the old image of a published item, which the website still shows", async () => {
    person.status = "published";
    await open();
    await click("移除圖片");
    await click("儲存草稿");
    expect(writes).toEqual([SAVE]);
  });

  it("deletes an upload that finishes after leaving", async () => {
    await open();
    await click("移除圖片");
    holdUploads = true;
    await chooseFile();
    await leave();
    expect(writes).toEqual([]);
    await act(async () => finishUpload!());
    expect(writes).toEqual([removal(upload(1))]);
  });
});
