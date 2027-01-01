import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import jwt from "jsonwebtoken";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { projectsToTypeScript, type ProjectRow } from "../src/contentConverters.js";
import { extractSlugs } from "../src/publishGuard.js";

// No database and no GitHub: fetch is replaced, and any URL the fake doesn't
// know throws. (Faking fetch rather than using vi.mock also keeps this working
// when the shell's drive letter is lowercase, where vitest misses the mocks.)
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

type Row = ProjectRow & { id: string; status: string };

const FILE_PATH = "src/data/projects.ts";
let rows: Row[] = [];
/** File on main; null makes GitHub answer 500. */
let mainFile: string | null = null;
/** Content committed to the PR branch, if any. */
let committed: string | null = null;
let githubCalls = 0;
let pullFails = false;
let statusWriteFails = false;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

async function fakeFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const url = new URL(input instanceof Request ? input.url : input);
  const method = init.method ?? "GET";

  if (url.origin === env.SUPABASE_URL && url.pathname === "/rest/v1/content_projects") {
    if (method === "GET") return json(rows);
    if (method === "PATCH") {
      if (statusWriteFails) return json({ message: "db boom" }, 500);
      const row = rows.find((r) => `eq.${r.id}` === url.searchParams.get("id"));
      if (row) return json(Object.assign(row, JSON.parse(String(init.body))));
    }
  }
  if (url.origin === "https://api.github.com") {
    githubCalls++;
    if (mainFile === null) return json({ message: "boom" }, 500);
    const path = url.pathname.replace("/repos/owner/repo/", "");
    if (path === `contents/${FILE_PATH}` && method === "GET") {
      return json({ content: Buffer.from(mainFile).toString("base64"), sha: "file-sha" });
    }
    if (path === `contents/${FILE_PATH}` && method === "PUT") {
      const { content, branch } = JSON.parse(String(init.body));
      expect(branch).toMatch(/^content\/projects-/);
      committed = Buffer.from(content, "base64").toString("utf8");
      return json({});
    }
    if (path === "git/ref/heads/main") return json({ object: { sha: "main-sha" } });
    if (path === "git/refs" && method === "POST") return json({});
    if (path === "pulls" && method === "POST") {
      // The row must not be marked published before the PR exists.
      expect(statusOf("id-draft")).toBe("draft");
      if (pullFails) return json({ message: "boom" }, 500);
      return json({ html_url: "https://example.test/pr/1", number: 1 });
    }
  }
  throw new Error(`Unexpected request in test: ${method} ${url}`);
}

const row = (slug: string, status: string): Row => ({
  id: `id-${slug}`,
  status,
  project_id: slug,
  title: slug,
  year: 2026,
  project_status: "Active",
  summary: slug,
  cover_image_url: null,
  technologies: [],
  research_areas: [],
});

const realFetch = globalThis.fetch;
const token = jwt.sign({ sub: "1", username: "tester" }, env.JWT_SECRET);
let server: Server;
let base: string;

beforeAll(async () => {
  const { contentRouter } = await import("../src/routes/content.js");
  const app = express().use(express.json()).use("/api/content", contentRouter);
  await new Promise<void>((resolve) => {
    server = app.listen(0, "127.0.0.1", resolve);
  });
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/content/projects/drafts`;
}, 60_000);
afterAll(() => new Promise((resolve) => server.close(resolve)));

beforeEach(() => {
  vi.stubGlobal("fetch", fakeFetch);
  vi.spyOn(console, "error").mockImplementation(() => {});
  rows = [row("draft", "draft"), row("live", "published"), row("old", "archived")];
  mainFile = null;
  committed = null;
  githubCalls = 0;
  pullFails = false;
  statusWriteFails = false;
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const onMain = (...slugs: string[]) => {
  mainFile = projectsToTypeScript(slugs.map((slug) => row(slug, "published")));
};

async function publish(id: string, body?: unknown, authorization = `Bearer ${token}`) {
  const res = await realFetch(`${base}/${id}/publish`, {
    method: "PATCH",
    headers: { authorization, ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
}
const statusOf = (id: string) => rows.find((r) => r.id === id)?.status;

describe("PATCH /:type/drafts/:id/publish", () => {
  it("publishes when nothing on main is removed", async () => {
    onMain("live");
    expect(await publish("id-draft")).toEqual({
      status: 200,
      body: { prUrl: "https://example.test/pr/1", prNumber: 1 },
    });
    expect(extractSlugs(committed ?? "")).toEqual(["draft", "live"]);
    expect(statusOf("id-draft")).toBe("published");
  });

  it.each([undefined, {}, { confirmRemovals: "true" }])("refuses removals with body %j", async (body) => {
    onMain("live", "repo-only", "old");
    const res = await publish("id-draft", body);
    expect(res.status).toBe(409);
    expect(res.body.details).toEqual(["repo-only", "old"]);
    expect(committed).toBeNull();
    expect(statusOf("id-draft")).toBe("draft");
  });

  it("goes ahead when removals are confirmed", async () => {
    onMain("live", "repo-only");
    expect((await publish("id-draft", { confirmRemovals: true })).status).toBe(200);
    expect(extractSlugs(committed ?? "")).toEqual(["draft", "live"]);
  });

  it("does not publish when main can't be checked", async () => {
    const res = await publish("id-draft");
    expect(res.status).toBe(502);
    expect(JSON.stringify(res.body)).not.toContain("GitHub API");
    expect(committed).toBeNull();
    expect(statusOf("id-draft")).toBe("draft");
  });

  it("leaves the status unchanged when the PR can't be opened", async () => {
    onMain("live");
    pullFails = true;
    const res = await publish("id-draft");
    expect(res.status).toBe(502);
    expect(res.body).not.toHaveProperty("prUrl");
    expect(JSON.stringify(res.body)).not.toContain("GitHub API");
    expect(statusOf("id-draft")).toBe("draft");
  });

  it("names the open PR when the status can't be saved", async () => {
    onMain("live");
    statusWriteFails = true;
    const res = await publish("id-draft");
    expect(res.status).toBe(502);
    expect(res.body).toMatchObject({ prUrl: "https://example.test/pr/1", prNumber: 1 });
    expect(JSON.stringify(res.body)).not.toContain("db boom");
    expect(statusOf("id-draft")).toBe("draft");
  });

  it("requires a valid token", async () => {
    onMain("live");
    expect((await publish("id-draft", undefined, "Bearer nope")).status).toBe(401);
    expect(githubCalls).toBe(0);
  });

  it("returns 404 for an unknown id", async () => {
    expect((await publish("id-missing")).status).toBe(404);
    expect(githubCalls).toBe(0);
  });
});
