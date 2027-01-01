import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import jwt from "jsonwebtoken";
import { afterAll, beforeAll, expect, it, vi } from "vitest";

// No database and no GitHub: every outgoing request fails, which still counts against the limit.
const { env } = vi.hoisted(() => {
  const env = {
    JWT_SECRET: "test-only-secret",
    SUPABASE_URL: "http://supabase.test",
    SUPABASE_SERVICE_ROLE_KEY: "test-only-key",
    GITHUB_TOKEN: "test-only-token",
    GITHUB_OWNER: "owner",
    GITHUB_REPO: "repo",
  };
  Object.assign(process.env, env);
  return { env };
});

const realFetch = globalThis.fetch;
let server: Server;
let base: string;

beforeAll(async () => {
  vi.stubGlobal("fetch", async () => Response.json({ message: "boom" }, { status: 500 }));
  vi.spyOn(console, "error").mockImplementation(() => {});
  const { publishingRouter } = await import("../src/routes/publishing.js");
  const { contentRouter } = await import("../src/routes/content.js");
  const { newsAutomationRouter } = await import("../src/routes/newsAutomation.js");
  const app = express()
    .use(express.json())
    .use("/api/content", publishingRouter)
    .use("/api/content", contentRouter)
    .use("/api/news", newsAutomationRouter);
  await new Promise<void>((resolve) => {
    server = app.listen(0, "127.0.0.1", resolve);
  });
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
}, 60_000);
afterAll(async () => {
  await new Promise((resolve) => server.close(resolve));
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const ROUTES = [
  ["POST", "/content/projects/submit"],
  ["PATCH", "/content/projects/drafts/1/publish"],
  ["PATCH", "/news/drafts/1/approve"],
] as const;

function send([method, path]: (typeof ROUTES)[number], sub: string) {
  const token = jwt.sign({ sub, username: "tester" }, env.JWT_SECRET);
  return realFetch(`${base}${path}`, { method, headers: { authorization: `Bearer ${token}` } });
}

it("answers the 11th request within the window with 429, whichever route it uses", async () => {
  for (let i = 0; i < 10; i++) {
    expect((await send(ROUTES[i % ROUTES.length], "1")).status).not.toBe(429);
  }
  for (const route of ROUTES) {
    const res = await send(route, "1");
    expect(res.status).toBe(429);
    expect(Number(res.headers.get("retry-after"))).toBeGreaterThan(0);
    expect(await res.json()).toEqual({ error: "發布操作太頻繁，請稍後再試。" });
  }
  // Another user has an allowance of their own.
  expect((await send(ROUTES[0], "2")).status).not.toBe(429);
});
