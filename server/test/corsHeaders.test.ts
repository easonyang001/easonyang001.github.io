import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, expect, it, vi } from "vitest";

const ORIGIN = "https://admin.test";
vi.hoisted(() => {
  Object.assign(process.env, {
    PORT: "0",
    ALLOWED_ORIGINS: "https://admin.test",
    JWT_SECRET: "test-only-secret",
    DATABASE_URL: "postgres://unused.test/none",
    SUPABASE_URL: "http://supabase.test",
    SUPABASE_SERVICE_ROLE_KEY: "test-only-key",
    GITHUB_TOKEN: "test-only-token",
    GITHUB_OWNER: "owner",
    GITHUB_REPO: "repo",
  });
});

const realFetch = globalThis.fetch;
let server: Server;

beforeAll(async () => {
  // The audit log is the only thing here that would reach the database.
  vi.stubGlobal("fetch", (input: RequestInfo | URL, init?: RequestInit) =>
    String(input).startsWith("http://supabase.test") ? Promise.resolve(new Response(null, { status: 201 })) : realFetch(input, init)
  );
  vi.spyOn(console, "log").mockImplementation(() => {});
  ({ server } = await import("../src/index.js"));
  if (!server.listening) await new Promise((resolve) => server.once("listening", resolve));
}, 60_000);
afterAll(() => new Promise((resolve) => server.close(resolve)));

it("lets the admin frontend read Retry-After on a rate-limited login", async () => {
  // An empty body is refused before any database lookup, but still counts as an attempt.
  const attempt = () =>
    fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/api/login`, {
      method: "POST",
      headers: { Origin: ORIGIN },
    });
  for (let i = 0; i < 5; i++) expect((await attempt()).status).toBe(400);

  const limited = await attempt();
  expect(limited.status).toBe(429);
  expect(limited.headers.get("Retry-After")).toMatch(/^\d+$/);
  expect(limited.headers.get("Access-Control-Allow-Origin")).toBe(ORIGIN);
  expect(limited.headers.get("Access-Control-Expose-Headers")).toBe("Retry-After");
});
