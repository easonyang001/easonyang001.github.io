import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import jwt from "jsonwebtoken";
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";

// No database: fetch is replaced, and any request the fake doesn't know throws.
const { env } = vi.hoisted(() => {
  const env = {
    JWT_SECRET: "test-only-secret",
    SUPABASE_URL: "http://supabase.test",
    SUPABASE_SERVICE_ROLE_KEY: "test-only-key",
  };
  Object.assign(process.env, env);
  return { env };
});

const row = (n: number, overrides: Record<string, unknown> = {}) => ({
  id: `id-${n}`,
  at: "2027-01-01T01:30:00Z",
  actor: "tester",
  action: "update",
  entity_type: "news",
  entity_id: "0a1b2c3d-0000-4000-8000-000000000000",
  result: "success",
  metadata: { status: 200, slug: "sample-entry", fields: ["summary"] },
  ...overrides,
});

const realFetch = globalThis.fetch;
const token = jwt.sign({ sub: "1", username: "tester" }, env.JWT_SECRET);
let reply: () => Response;
let asked: URLSearchParams[];
let server: Server;
let base: string;

beforeAll(async () => {
  const app = express()
    .use(express.json())
    .use("/api/audit", (await import("../src/routes/audit.js")).auditRouter);
  await new Promise<void>((resolve) => {
    server = app.listen(0, "127.0.0.1", resolve);
  });
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/audit`;
}, 60_000);
afterAll(() => new Promise((resolve) => server.close(resolve)));

beforeEach(() => {
  asked = [];
  reply = () => Response.json([row(1)]);
  vi.stubGlobal("fetch", async (input: string | URL, init: RequestInit = {}) => {
    const url = new URL(input);
    if ((init.method ?? "GET") !== "GET" || url.pathname !== "/rest/v1/admin_audit_log") {
      throw new Error(`Unexpected request in test: ${init.method} ${url}`);
    }
    asked.push(url.searchParams);
    return reply();
  });
  vi.stubGlobal("console", { ...console, error: vi.fn() });
});
afterEach(() => vi.unstubAllGlobals());

const call = (query = "", init: RequestInit = {}) =>
  realFetch(base + query, { headers: { authorization: `Bearer ${token}` }, ...init });

it("needs a valid session", async () => {
  expect((await call("", { headers: {} })).status).toBe(401);
  expect((await call("", { headers: { authorization: "Bearer nope" } })).status).toBe(401);
  expect(asked).toEqual([]);
});

it("returns the newest page first and says whether another follows", async () => {
  reply = () => Response.json(Array.from({ length: 31 }, (_, n) => row(n)));
  const body = await (await call()).json();
  expect(body).toMatchObject({ page: 1, hasMore: true });
  expect(body.entries).toHaveLength(30);
  expect(Object.fromEntries(asked[0])).toMatchObject({ order: "at.desc,id.desc", offset: "0", limit: "31" });
  expect(asked[0].has("action")).toBe(false);

  reply = () => Response.json([row(1)]);
  expect(await (await call("?page=3")).json()).toMatchObject({ page: 3, hasMore: false });
  expect(asked[1].get("offset")).toBe("60");
});

it("filters by action and entity type", async () => {
  await call("?action=approve&type=news_draft");
  expect(asked[0].get("action")).toBe("eq.approve");
  expect(asked[0].get("entity_type")).toBe("eq.news_draft");
});

it.each(["?action=nope", "?type=users", "?action=login&action=delete", "?page=0", "?page=1.5", "?page=-1", "?page=999999"])(
  "refuses %s without asking the database",
  async (query) => {
    expect((await call(query)).status).toBe(400);
    expect(asked).toEqual([]);
  }
);

it("returns only whitelisted fields, whatever the row holds", async () => {
  reply = () =>
    Response.json([
      row(1, {
        password_hash: "secret",
        request_id: "secret",
        metadata: { status: 200, slug: "Not a slug secret", fields: ["title", "<p>secret</p>"], body: "secret", prNumber: 7 },
      }),
      row(2, { metadata: null }),
    ]);
  const text = await (await call()).text();
  expect(text).not.toContain("secret");
  const { entries } = JSON.parse(text);
  expect(Object.keys(entries[0]).sort()).toEqual(
    ["action", "actor", "at", "entityId", "entityType", "id", "metadata", "result"]
  );
  expect(entries[0].metadata).toEqual({ status: 200, fields: ["title"], prNumber: 7 });
  expect(entries[1].metadata).toEqual({ status: 0 });
});

it.each([
  ["PGRST205", 503],
  ["XX000", 502],
])("hides database error %s", async (code, status) => {
  reply = () => Response.json({ code, message: "admin_audit_log internals" }, { status: 400 });
  const res = await call();
  expect(res.status).toBe(status);
  expect(await res.text()).not.toMatch(/admin_audit_log|PGRST|internals/);
});

it("offers no way to change entries", async () => {
  for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
    expect((await call("", { method, headers: { authorization: `Bearer ${token}` } })).status).toBe(404);
  }
  expect(asked).toEqual([]);
});
