import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { login, verifySession } from "../auth/api.ts";
import { AdminApiError, adminRequest, onUnauthorized } from "./apiClient.ts";
import { createDraft, deleteDraft, publishDraft } from "./content.ts";
import { approveNewsDraft, updateNewsDraft } from "./newsDrafts.ts";
import { deleteImageFile } from "./uploadImage.ts";

const fetchMock = vi.fn<typeof fetch>();

const reply = (status: number, body?: unknown) =>
  fetchMock.mockResolvedValueOnce(new Response(body === undefined ? null : JSON.stringify(body), { status }));

async function failure(promise: Promise<unknown>): Promise<AdminApiError> {
  const error = await promise.then(
    () => null,
    (err: unknown) => err
  );
  expect(error).toBeInstanceOf(AdminApiError);
  return error as AdminApiError;
}

beforeEach(() => {
  vi.stubEnv("VITE_API_BASE_URL", "https://api.test");
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("requests", () => {
  it("sends the token and a JSON body, and returns the parsed response", async () => {
    reply(201, { id: "1", status: "draft" });
    await expect(createDraft("tok", "news", { title: "x" })).resolves.toEqual({ id: "1", status: "draft" });
    expect(fetchMock).toHaveBeenCalledWith("https://api.test/api/content/news/drafts", {
      method: "POST",
      headers: { Authorization: "Bearer tok", "Content-Type": "application/json" },
      body: '{"title":"x"}',
    });
  });

  it("sends no body or content type when there is nothing to send", async () => {
    reply(200, { prUrl: "https://example.test/pr/1" });
    await publishDraft("tok", "people", "7");
    expect(fetchMock).toHaveBeenCalledWith("https://api.test/api/content/people/drafts/7/publish", {
      method: "PATCH",
      headers: { Authorization: "Bearer tok" },
      body: undefined,
    });
  });

  it("accepts an empty 204 response", async () => {
    reply(204);
    await expect(deleteDraft("tok", "news", "1")).resolves.toBeUndefined();
  });

  it("logs in without an Authorization header", async () => {
    reply(200, { token: "jwt" });
    await expect(login("user", "pass")).resolves.toBe("jwt");
    expect(fetchMock.mock.calls[0][1]?.headers).toEqual({ "Content-Type": "application/json" });
  });
});

describe("errors", () => {
  it("maps validation details to fields", async () => {
    reply(400, {
      error: "Invalid content",
      details: ["news_id must be a lowercase-hyphen slug", "title must be 1-200 characters"],
    });
    const error = await failure(createDraft("tok", "news", {}));
    expect(error.status).toBe(400);
    expect(error.summary).toBe("內容未通過檢查");
    expect(error.fieldErrors).toEqual({
      news_id: "只能使用小寫英文、數字和連字號",
      title: "長度必須是 1 到 200 個字元",
    });
    expect(error.message).toBe(
      "內容未通過檢查：news_id 只能使用小寫英文、數字和連字號；title 長度必須是 1 到 200 個字元"
    );
  });

  it("maps a field message sent as the error itself", async () => {
    reply(400, { error: "content_md must be a non-empty string" });
    const error = await failure(updateNewsDraft("tok", "1", { content_md: "" }));
    expect(error.fieldErrors).toEqual({ content_md: "不能空白" });
    expect(error.message).toBe("content_md 不能空白");
  });

  it.each([
    ["content publish", () => publishDraft("tok", "news", "1")],
    ["news draft approve", () => approveNewsDraft("tok", "1")],
  ])("lists the slugs a %s would remove", async (_name, send) => {
    const summary = "發布後會從網站移除 2 筆現有內容，尚未發布";
    reply(409, { error: summary, details: ["first-entry", "old-entry"] });
    const error = await failure(send());
    expect(error.isConflict).toBe(true);
    expect(error.summary).toBe(summary);
    expect(error.details).toEqual(["first-entry", "old-entry"]);
    expect(error.fieldErrors).toEqual({});
    expect(error.message).toBe(`${summary}：first-entry；old-entry`);
  });

  it("reports a duplicate slug as a conflict on that field", async () => {
    reply(409, { error: "news_id already exists" });
    const error = await failure(createDraft("tok", "news", {}));
    expect(error.isConflict).toBe(true);
    expect(error.details).toEqual([]);
    expect(error.fieldErrors).toEqual({ news_id: "已經有相同的值" });
  });

  it("keeps unmapped backend wording next to a Chinese message", async () => {
    reply(400, { error: "Brief has no sources" });
    expect((await failure(adminRequest("/x"))).message).toBe("送出的內容有誤（Brief has no sources）");
  });

  it("falls back to the status when the body is not JSON", async () => {
    fetchMock.mockResolvedValueOnce(new Response("<html>Bad gateway</html>", { status: 502 }));
    expect((await failure(adminRequest("/x"))).message).toBe("後台服務發生錯誤，請稍後再試");
  });

  it("rejects a successful response that is not JSON", async () => {
    fetchMock.mockResolvedValueOnce(new Response("<html></html>", { status: 200 }));
    expect((await failure(adminRequest("/x"))).message).toBe("後台服務的回應格式不正確，請稍後再試");
  });

  it("reports an unreachable backend", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    const error = await failure(adminRequest("/x"));
    expect(error.isNetworkError).toBe(true);
    expect(error.message).toBe("無法連線到後台服務，請檢查網路後再試");
  });
});

describe("401 handling", () => {
  it("calls the registered handler and still rejects, until unregistered", async () => {
    const handler = vi.fn();
    const unregister = onUnauthorized(handler);

    reply(401, { error: "Invalid or expired token" });
    const error = await failure(deleteImageFile("tok", "news/a.png"));
    expect(error.isUnauthorized).toBe(true);
    expect(error.message).toBe("登入已到期，請重新登入");
    expect(handler).toHaveBeenCalledExactlyOnceWith(error, "tok");

    unregister();
    reply(401, { error: "Invalid or expired token" });
    await failure(deleteImageFile("tok", "news/a.png"));
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it("sends the same request once more with the token the handler gives", async () => {
    const handler = vi.fn().mockResolvedValue("new");
    const unregister = onUnauthorized(handler);
    const send = () => adminRequest("/x", { method: "PUT", token: "old", json: { title: "[SAMPLE]" } });
    const sent = () =>
      fetchMock.mock.calls.map(([, init]) => [init!.method, (init!.headers as Record<string, string>).Authorization, init!.body]);

    reply(401, { error: "Invalid or expired token" });
    reply(200, { ok: true });
    await expect(send()).resolves.toEqual({ ok: true });
    const body = '{"title":"[SAMPLE]"}';
    expect(sent()).toEqual([["PUT", "Bearer old", body], ["PUT", "Bearer new", body]]);

    reply(401, { error: "Invalid or expired token" });
    reply(401, { error: "Invalid or expired token" });
    expect((await failure(send())).isUnauthorized).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect(handler).toHaveBeenCalledTimes(2);
    unregister();
  });

  it("does not call a session invalid when the backend gives no answer", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    expect((await failure(verifySession("tok"))).isNetworkError).toBe(true);
    reply(502);
    expect((await failure(verifySession("tok"))).status).toBe(502);
  });

  it("stays quiet for other errors, a wrong password and the initial session check", async () => {
    const handler = vi.fn();
    const unregister = onUnauthorized(handler);

    reply(500, { error: "Internal error" });
    await failure(adminRequest("/x", { token: "tok" }));
    reply(401, { error: "Invalid username or password" });
    expect((await failure(login("user", "nope"))).message).toBe("帳號或密碼錯誤");
    reply(401, { error: "Invalid or expired token" });
    await expect(verifySession("old")).resolves.toBe(false);

    expect(handler).not.toHaveBeenCalled();
    unregister();
  });
});
