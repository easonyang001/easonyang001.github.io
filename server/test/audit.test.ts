import { readFileSync } from "node:fs";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import bcrypt from "bcryptjs";
import express from "express";
import jwt from "jsonwebtoken";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { auditMetadata as AuditMetadata } from "../src/audit.js";
import { newsToTypeScript, type NewsRow } from "../src/contentConverters.js";

// No database and no GitHub: fetch and the login query are replaced, and any URL the fake doesn't know throws.
const { env } = vi.hoisted(() => {
  const env = {
    JWT_SECRET: "test-only-secret",
    DATABASE_URL: "postgres://unused.test/none",
    SUPABASE_URL: "http://supabase.test",
    SUPABASE_SERVICE_ROLE_KEY: "test-only-key",
    GITHUB_TOKEN: "test-only-github-token",
    GITHUB_OWNER: "owner",
    GITHUB_REPO: "repo",
  };
  Object.assign(process.env, env);
  return { env };
});

const ID = "0a1b2c3d-0000-4000-8000-000000000000";
const PASSWORD = "correct-horse-battery";
const TYPED_USERNAME = "typed-into-the-wrong-field";
const BODY_TEXT = "confidential-body-text";
const IMAGE = "news/1700000000000-photo.png";

type Entry = Record<string, unknown> & { metadata: Record<string, unknown> };
let entries: Entry[] = [];
let auditWrite: "ok" | "error" | "throws" | "hangs" = "ok";
let newsRow: NewsRow & { id: string; status: string };
let draft: Record<string, unknown>;
let mainFile = "";
let githubFails = false;
let pullMerged = false;

async function fakeFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const url = new URL(input instanceof Request ? input.url : input);
  const method = init.method ?? "GET";

  if (url.origin === env.SUPABASE_URL) {
    if (url.pathname === "/rest/v1/admin_audit_log" && method === "POST") {
      if (auditWrite === "throws") throw new Error("audit database unreachable");
      if (auditWrite === "hangs") return new Promise(() => {});
      if (auditWrite === "error") return Response.json({ code: "42P01", message: "no such table" }, { status: 404 });
      entries.push(JSON.parse(String(init.body)));
      return new Response(null, { status: 201 });
    }
    if (url.pathname === "/rest/v1/content_news") {
      if (method === "GET") return Response.json([newsRow]);
      if (method === "DELETE") return new Response(null, { status: 204 });
      const sent = JSON.parse(String(init.body));
      // A create asks for one object, an update for a list.
      if (method === "POST") return Response.json({ ...newsRow, ...sent }, { status: 201 });
      if (method === "PATCH") return Response.json([{ ...newsRow, ...sent }]);
    }
    if (url.pathname === "/rest/v1/news_drafts") {
      if (method === "GET") return Response.json([draft]);
      if (method === "PATCH") return Response.json([{ ...draft, ...JSON.parse(String(init.body)) }]);
    }
    if (url.pathname === "/storage/v1/object/content-images" && method === "DELETE") return Response.json([]);
  }
  if (url.origin === "https://api.github.com") {
    if (githubFails) return Response.json({ message: "boom" }, { status: 500 });
    const path = url.pathname.replace("/repos/owner/repo/", "");
    if (path === "contents/src/data/news.ts") {
      return Response.json(method === "GET" ? { content: Buffer.from(mainFile).toString("base64"), sha: "s" } : {});
    }
    if (path === "git/ref/heads/main") return Response.json({ object: { sha: "s" } });
    if (path === "git/refs") return Response.json({});
    if (path === "pulls/7") return Response.json({ state: pullMerged ? "closed" : "open", merged_at: pullMerged ? "2027-01-01T00:00:00Z" : null });
    if (path === "pulls") {
      return Response.json(method === "GET" ? [] : { html_url: "https://example.test/pr/7", number: 7 });
    }
  }
  throw new Error(`Unexpected request in test: ${method} ${url}`);
}

const realFetch = globalThis.fetch;
const token = jwt.sign({ sub: "1", username: "tester" }, env.JWT_SECRET);
let auditMetadata: typeof AuditMetadata;
let query: ReturnType<typeof vi.spyOn>;
let server: Server;
let base: string;

beforeAll(async () => {
  ({ auditMetadata } = await import("../src/audit.js"));
  const { pool } = await import("../src/db.js");
  const user = { id: "1", username: "tester", password_hash: await bcrypt.hash(PASSWORD, 4) };
  query = vi.spyOn(pool, "query").mockImplementation((async (_sql: string, [name]: string[]) => {
    if (name === "db-down") throw new Error("connection refused");
    return { rows: name === user.username ? [user] : [] };
  }) as never);

  const app = express()
    .use(express.json())
    .use("/api", (await import("../src/auth.js")).authRouter)
    .use("/api/images", (await import("../src/routes/images.js")).imagesRouter)
    .use("/api/content", (await import("../src/routes/publishing.js")).publishingRouter)
    .use("/api/content", (await import("../src/routes/content.js")).contentRouter)
    .use("/api/news", (await import("../src/routes/newsAutomation.js")).newsAutomationRouter);
  await new Promise<void>((resolve) => {
    server = app.listen(0, "127.0.0.1", resolve);
  });
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
}, 60_000);
afterAll(() => {
  query.mockRestore();
  return new Promise((resolve) => server.close(resolve));
});

let logged: ReturnType<typeof vi.fn>;
beforeEach(() => {
  vi.stubGlobal("fetch", fakeFetch);
  logged = vi.fn();
  vi.stubGlobal("console", { ...console, error: logged });
  entries = [];
  auditWrite = "ok";
  githubFails = false;
  newsRow = {
    id: ID,
    status: "draft",
    news_id: "sample-entry",
    date: "2026-01-01",
    category: "Event",
    title: "[SAMPLE] Title",
    summary: "[SAMPLE] Summary",
    content: null,
    cover_image_url: null,
    related_project_id: null,
    related_publication_id: null,
    external_url: null,
  };
  draft = { id: ID, week_label: "2026-W01", title: "Weekly", status: "draft", content_md: `# Weekly\n\n${BODY_TEXT}` };
  mainFile = newsToTypeScript([]);
});
afterEach(() => vi.unstubAllGlobals());

async function call(method: string, path: string, body?: unknown, auth = `Bearer ${token}`) {
  const res = await realFetch(`${base}${path}`, {
    method,
    headers: { authorization: auth, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  await res.text();
  return res;
}

/** The entry is written after the response, so it may arrive a moment later. */
async function onlyEntry(): Promise<Entry> {
  await vi.waitFor(() => expect(entries.length).toBeGreaterThan(0));
  expect(entries).toHaveLength(1);
  const [entry] = entries;
  expect(Object.keys(entry).sort()).toEqual(
    ["action", "actor", "entity_id", "entity_type", "metadata", "request_id", "result"]
  );
  const text = JSON.stringify(entry);
  for (const secret of [PASSWORD, TYPED_USERNAME, BODY_TEXT, token, ...Object.values(env)]) {
    expect(text).not.toContain(secret);
  }
  return entry;
}

const edited = () => {
  const { id: _id, status: _status, ...fields } = newsRow;
  return { ...fields, summary: BODY_TEXT, content: `<p>${BODY_TEXT}</p>`, password: PASSWORD, token };
};

// The login limiter allows five attempts, all used here.
describe("sign-in", () => {
  it("records a success with the account's name", async () => {
    const res = await call("POST", "/login", { username: "tester", password: PASSWORD }, "");
    expect(res.status).toBe(200);
    const entry = await onlyEntry();
    expect(entry).toMatchObject({ action: "login", actor: "tester", result: "success", metadata: { status: 200 } });
    expect(entry.request_id).toBe(res.headers.get("X-Request-Id"));
  });

  it.each([
    ["an unknown username", { username: TYPED_USERNAME, password: PASSWORD }, 401],
    ["a wrong password", { username: "tester", password: TYPED_USERNAME }, 401],
    ["a database error", { username: "db-down", password: PASSWORD }, 500],
  ])("records a failure without what was typed: %s", async (_name, body, status) => {
    expect((await call("POST", "/login", body, "")).status).toBe(status);
    expect(await onlyEntry()).toMatchObject({ action: "login", actor: null, result: "failure", metadata: { status } });
  });
});

describe("actions", () => {
  const news = `/content/news/drafts/${ID}`;
  const slug = "sample-entry";

  it.each<[string, string, string, unknown, string, Record<string, unknown>]>([
    ["create", "POST", "/content/news/drafts", "edited", "news", { status: 201, slug }],
    ["update", "PUT", news, "edited", "news", { status: 200, slug, fields: ["summary", "content"] }],
    ["archive", "PATCH", `${news}/archive`, undefined, "news", { status: 200, slug }],
    ["delete", "DELETE", news, undefined, "news", { status: 204, slug }],
    ["publish", "PATCH", `${news}/publish`, undefined, "news", { status: 200, slug, prNumber: 7 }],
    ["update", "PATCH", `/news/drafts/${ID}`, { title: "Weekly", content_md: BODY_TEXT }, "news_draft", { status: 200, fields: ["content_md"] }],
    ["approve", "PATCH", `/news/drafts/${ID}/approve`, undefined, "news_draft", { status: 200, prNumber: 7 }],
    ["reject", "PATCH", `/news/drafts/${ID}/reject`, undefined, "news_draft", { status: 200 }],
    ["reopen", "PATCH", `/news/drafts/${ID}/reopen`, undefined, "news_draft", { status: 200 }],
  ])("records %s (%s %s)", async (action, method, path, body, entityType, metadata) => {
    const res = await call(method, path, body === "edited" ? edited() : body);
    expect(res.status).toBe(metadata.status);
    expect(await onlyEntry()).toEqual({
      actor: "tester",
      action,
      entity_type: entityType,
      entity_id: ID,
      result: "success",
      metadata,
      request_id: res.headers.get("X-Request-Id"),
    });
  });

  it("records submitting a type, and that removals were confirmed", async () => {
    newsRow.status = "published";
    mainFile = newsToTypeScript([{ ...newsRow, news_id: "repo-only" }]);
    await call("POST", "/content/news/submit", { confirmRemovals: true });
    expect(await onlyEntry()).toMatchObject({
      action: "submit",
      entity_type: "news",
      entity_id: null,
      result: "success",
      metadata: { status: 200, outcome: "opened", prNumber: 7, confirmedRemovals: true },
    });
  });

  it("records checking a draft's pull request only when that moved the draft on", async () => {
    Object.assign(draft, { status: "approved", pr_number: 7 });
    pullMerged = false;
    await call("GET", `/news/drafts/${ID}/status`);
    pullMerged = true;
    await call("GET", `/news/drafts/${ID}/status`);
    expect(await onlyEntry()).toMatchObject({
      action: "refresh",
      entity_id: ID,
      metadata: { status: 200, outcome: "merged", prNumber: 7 },
    });
  });

  it("records deleting an image by its path", async () => {
    expect((await call("DELETE", `/images/${IMAGE}`)).status).toBe(204);
    expect(await onlyEntry()).toMatchObject({ action: "delete", entity_type: "image", entity_id: IMAGE });
  });

  it("records a refusal and a failure, without an unchecked id or type", async () => {
    newsRow.status = "published";
    await call("DELETE", news);
    expect(await onlyEntry()).toMatchObject({ result: "failure", entity_id: ID, metadata: { status: 403 } });

    entries = [];
    githubFails = true;
    await call("PATCH", `${news}/publish`);
    expect(await onlyEntry()).toMatchObject({ action: "publish", result: "failure", metadata: { status: 502 } });

    entries = [];
    await call("POST", `/content/${TYPED_USERNAME}/submit`);
    expect(await onlyEntry()).toMatchObject({ result: "failure", entity_type: null, metadata: { status: 400 } });

    entries = [];
    await call("DELETE", `/images/${TYPED_USERNAME}`);
    expect(await onlyEntry()).toMatchObject({ result: "failure", entity_id: null });
  });

  it("records nothing for reads or without a valid token", async () => {
    await call("GET", news);
    expect((await call("DELETE", news, undefined, "Bearer nope")).status).toBe(401);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(entries).toEqual([]);
  });
});

describe("when the entry cannot be written", () => {
  it.each(["error", "throws"] as const)("the action still succeeds and the problem is logged: %s", async (mode) => {
    auditWrite = mode;
    expect((await call("PUT", `/content/news/drafts/${ID}`, edited())).status).toBe(200);
    await vi.waitFor(() => expect(logged).toHaveBeenCalled());
    const log = JSON.stringify(logged.mock.calls);
    expect(log).toContain("Audit log write failed");
    expect(log).not.toContain(BODY_TEXT);
  });

  it("the response does not wait for it", async () => {
    auditWrite = "hangs";
    expect((await call("PATCH", `/content/news/drafts/${ID}/archive`)).status).toBe(200);
  });
});

it("drops anything that is not a known, well-formed detail", () => {
  const details = {
    slug: `Not a slug ${BODY_TEXT}`,
    fields: ["content", `<p>${BODY_TEXT}</p>`],
    prNumber: token,
    outcome: PASSWORD,
    body: BODY_TEXT,
    password: PASSWORD,
    token,
  };
  expect(auditMetadata(200, details as never)).toEqual({ status: 200, fields: ["content"] });
});

it("migration 014 can be run twice and lets only the backend in", () => {
  const sql = readFileSync(new URL("../../supabase/migrations/014_admin_audit_log.sql", import.meta.url), "utf8")
    .replace(/--.*$/gm, "")
    .toLowerCase();
  expect(sql.match(/create (table|index)(?! if not exists)/g)).toBeNull();
  expect(sql).toContain("enable row level security");
  expect(sql).not.toContain("create policy");
  expect(sql.match(/grant .*;/g)).toEqual(["grant select, insert on public.admin_audit_log to service_role;"]);
});
