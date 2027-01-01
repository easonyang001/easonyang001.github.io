import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import jwt from "jsonwebtoken";
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import {
  newsToTypeScript,
  peopleToTypeScript,
  projectsToTypeScript,
  publicationsToTypeScript,
  type ProjectRow,
} from "../src/contentConverters.js";
import type { ContentSync } from "../src/routes/publishing.js";

// No database and no GitHub: fetch is replaced, and any URL the fake doesn't know throws.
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

const START = Date.parse("2027-01-01T00:00:00Z");
let now = START;
let projectRows: (ProjectRow & { status: string })[] = [];
let files: Record<string, string> = {};
let branches: string[] = [];
let fileReads = 0;
let dbFails = false;

async function fakeFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const url = new URL(input instanceof Request ? input.url : input);
  expect(init.method ?? "GET").toBe("GET");

  if (url.origin === env.SUPABASE_URL) {
    if (dbFails) return Response.json({ message: "db boom" }, { status: 500 });
    return Response.json(url.pathname === "/rest/v1/content_projects" ? projectRows : []);
  }
  const path = url.href.replace("https://api.github.com/repos/owner/repo/", "");
  if (path.startsWith("pulls?state=open")) {
    return Response.json(
      branches.map((ref, i) => ({
        number: i + 1,
        title: "[SAMPLE]",
        html_url: `https://example.test/pull/${i + 1}`,
        created_at: "2027-01-01T00:00:00Z",
        head: { ref, repo: { full_name: "owner/repo" } },
      }))
    );
  }
  const type = /^contents\/src\/data\/(\w+)\.ts\?ref=main$/.exec(path)?.[1];
  if (!type) throw new Error(`Unexpected request in test: ${url}`);
  fileReads++;
  return Response.json({ content: Buffer.from(files[type]).toString("base64"), sha: "file-sha" });
}

const row = (slug: string, status = "published") => ({
  status,
  project_id: slug,
  title: `[SAMPLE] "${slug}"\n`,
  year: 2026,
  project_status: "Active",
  summary: slug,
  cover_image_url: null,
  technologies: ["A"],
  research_areas: [],
});

const realFetch = globalThis.fetch;
const token = jwt.sign({ sub: "1", username: "tester" }, env.JWT_SECRET);
let server: Server;
let url: string;

beforeAll(async () => {
  const { publishingRouter } = await import("../src/routes/publishing.js");
  const { contentRouter } = await import("../src/routes/content.js");
  const app = express().use("/api/content", publishingRouter).use("/api/content", contentRouter);
  await new Promise<void>((resolve) => {
    server = app.listen(0, "127.0.0.1", resolve);
  });
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/content/sync`;
}, 60_000);
afterAll(() => new Promise((resolve) => server.close(resolve)));

beforeEach(() => {
  vi.stubGlobal("fetch", fakeFetch);
  vi.spyOn(console, "error").mockImplementation(() => {});
  // Far enough ahead that the previous test's cache has expired.
  now += 3_600_000;
  vi.spyOn(Date, "now").mockImplementation(() => now);
  projectRows = [row("a"), row("b")];
  files = {
    news: newsToTypeScript([]),
    people: peopleToTypeScript([]),
    publications: publicationsToTypeScript([]),
    projects: projectsToTypeScript(projectRows),
  };
  branches = [];
  fileReads = 0;
  dbFails = false;
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const request = (auth = `Bearer ${token}`) => realFetch(url, { headers: { Authorization: auth } });
async function sync(): Promise<Record<string, ContentSync>> {
  const res = await request();
  expect(res.status).toBe(200);
  const body = (await res.json()) as ContentSync[];
  expect(body.map((entry) => entry.type)).toEqual(["news", "publications", "projects", "people"]);
  return Object.fromEntries(body.map((entry) => [entry.type, entry]));
}

it("requires a token", async () => {
  expect((await request("")).status).toBe(401);
  expect(fileReads).toBe(0);
});

it("reports in_sync when main matches, ignoring drafts and formatting", async () => {
  projectRows.push(row("new-draft", "draft"));
  files.projects = files.projects.replace(/title: /g, "title:\n      ").replace("];", "  // note\n];");
  expect((await sync()).projects).toEqual({
    type: "projects",
    state: "in_sync",
    added: [],
    changed: [],
    removed: [],
    pendingCount: 0,
    pulls: [],
  });
});

it("lists what the next publish would add, change and remove", async () => {
  files.projects = projectsToTypeScript([row("a"), row("b"), row("archived"), row("repo-only")]);
  projectRows = [row("new"), row("a"), { ...row("b"), summary: "edited" }, row("archived", "archived")];
  const result = await sync();
  expect(result.projects).toMatchObject({
    state: "pending_changes",
    added: ["new"],
    changed: ["b"],
    removed: ["repo-only", "archived"],
    pendingCount: 4,
  });
  expect(result.people.state).toBe("in_sync");
});

it("assigns open PRs to their type and keeps the differences visible", async () => {
  branches = ["content/projects-1767000000000", "news/publish-2026-W53", "digest/2026-W53", "content/news-1767000000000"];
  projectRows = [row("a")];
  const result = await sync();
  expect(result.projects).toMatchObject({ state: "pr_open", removed: ["b"], pulls: [{ number: 1 }] });
  expect(result.news).toMatchObject({ state: "pr_open", pendingCount: 0, pulls: [{ number: 2 }, { number: 4 }] });
  expect(result.people).toMatchObject({ state: "in_sync", pulls: [] });
});

it("caches main for a minute, but not the database", async () => {
  await sync();
  projectRows = [row("a")];
  expect((await sync()).projects.state).toBe("pending_changes");
  expect(fileReads).toBe(4);
  now += 60_000;
  await sync();
  expect(fileReads).toBe(8);
});

it("answers 502 without internals, and does not cache a failed read", async () => {
  const good = files.projects;
  files.projects = "";
  const failed = await request();
  expect(failed.status).toBe(502);
  files.projects = good;
  expect((await sync()).projects.state).toBe("in_sync");

  dbFails = true;
  const res = await request();
  expect(res.status).toBe(502);
  expect(await res.text()).not.toContain("boom");
});
