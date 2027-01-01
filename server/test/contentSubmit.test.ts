import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import jwt from "jsonwebtoken";
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { projectsToTypeScript, type ProjectRow } from "../src/contentConverters.js";
import { extractSlugs } from "../src/publishGuard.js";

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

const FILE_PATH = "src/data/projects.ts";
let rows: (ProjectRow & { status: string })[] = [];
/** File on main; null makes GitHub answer 500. */
let mainFile: string | null = null;
let openBranches: string[] = [];
let pullFails = false;
/** Every GitHub request that writes, in order. */
let writes: { request: string; body: Record<string, unknown> }[] = [];

async function fakeFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const url = new URL(input instanceof Request ? input.url : input);
  const method = init.method ?? "GET";
  // Submitting must leave every row as it is.
  if (url.origin === env.SUPABASE_URL && method === "GET") return Response.json(rows);

  if (url.origin === "https://api.github.com") {
    if (mainFile === null) return Response.json({ message: "boom" }, { status: 500 });
    const path = url.pathname.replace("/repos/owner/repo/", "");
    if (method === "GET") {
      if (path === `contents/${FILE_PATH}`) {
        return Response.json({ content: Buffer.from(mainFile).toString("base64"), sha: "file-sha" });
      }
      if (path === "git/ref/heads/main") return Response.json({ object: { sha: "main-sha" } });
      if (path.startsWith("git/ref/heads/")) return Response.json({ object: { sha: "head-sha" } });
      if (path === "git/commits/main-sha") return Response.json({ tree: { sha: "main-tree" } });
      if (path === "pulls") {
        return Response.json(
          openBranches.map((ref, i) => ({
            number: 20 - i,
            title: "[SAMPLE]",
            html_url: `https://example.test/pr/${20 - i}`,
            created_at: "2027-01-01T00:00:00Z",
            head: { ref, repo: { full_name: "owner/repo" } },
          }))
        );
      }
    } else {
      writes.push({ request: `${method} ${path}`, body: JSON.parse(String(init.body)) });
      if (path === "pulls") {
        return pullFails
          ? Response.json({ message: "boom" }, { status: 500 })
          : Response.json({ html_url: "https://example.test/pr/1", number: 1 });
      }
      if (path === "git/trees") return Response.json({ sha: "new-tree" });
      if (path === "git/commits") return Response.json({ sha: "new-commit" });
      if (path.startsWith("git/refs") || path === `contents/${FILE_PATH}`) return Response.json({});
    }
  }
  throw new Error(`Unexpected request in test: ${method} ${url}`);
}

const row = (slug: string, status = "published") => ({
  status,
  project_id: slug,
  title: `[SAMPLE] ${slug}`,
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
  const { publishingRouter } = await import("../src/routes/publishing.js");
  const { contentRouter } = await import("../src/routes/content.js");
  const app = express()
    .use(express.json())
    .use("/api/content", publishingRouter)
    .use("/api/content", contentRouter);
  await new Promise<void>((resolve) => {
    server = app.listen(0, "127.0.0.1", resolve);
  });
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/content`;
}, 60_000);
afterAll(() => new Promise((resolve) => server.close(resolve)));

beforeEach(() => {
  vi.stubGlobal("fetch", fakeFetch);
  vi.spyOn(console, "error").mockImplementation(() => {});
  rows = [row("new"), { ...row("live"), summary: "edited" }, row("draft", "draft")];
  mainFile = projectsToTypeScript([row("live")]);
  openBranches = [];
  pullFails = false;
  writes = [];
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function submit(body?: unknown, { type = "projects", auth = `Bearer ${token}` } = {}) {
  const res = await realFetch(`${base}/${type}/submit`, {
    method: "POST",
    headers: { authorization: auth, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
}

it("opens one PR with every published row", async () => {
  expect(await submit()).toEqual({
    status: 200,
    body: { result: "opened", prUrl: "https://example.test/pr/1", prNumber: 1 },
  });
  expect(writes.map((w) => w.request)).toEqual(["POST git/refs", `PUT contents/${FILE_PATH}`, "POST pulls"]);
  expect(writes[1].body.branch).toMatch(/^content\/projects-\d+$/);
  const committed = Buffer.from(String(writes[1].body.content), "base64").toString("utf8");
  expect(extractSlugs(committed)).toEqual(["new", "live"]);
  expect(committed).toContain("edited");
});

it("updates the newest PR of this type instead of opening another", async () => {
  openBranches = ["content/people-3", "content/projects-2", "content/projects-1"];
  expect((await submit()).body).toEqual({ result: "updated", prUrl: "https://example.test/pr/19", prNumber: 19 });
  expect(writes.map((w) => w.request)).toEqual([
    "POST git/trees",
    "POST git/commits",
    "PATCH git/refs/heads/content/projects-2",
  ]);
  const [tree, commit, ref] = writes.map((w) => w.body);
  expect(tree).toMatchObject({ base_tree: "main-tree", tree: [{ path: FILE_PATH }] });
  expect(extractSlugs((tree.tree as { content: string }[])[0].content)).toEqual(["new", "live"]);
  expect(commit).toMatchObject({ tree: "new-tree", parents: ["head-sha", "main-sha"] });
  expect(ref).toEqual({ sha: "new-commit", force: false });
});

it("does nothing when main already matches", async () => {
  mainFile = projectsToTypeScript(rows.filter((r) => r.status === "published"));
  expect(await submit()).toEqual({ status: 200, body: { result: "in_sync" } });
  expect(writes).toEqual([]);
});

it.each([undefined, {}, { confirmRemovals: "true" }])("refuses removals with body %j", async (body) => {
  mainFile = projectsToTypeScript([row("live"), row("archived"), row("repo-only")]);
  rows.push(row("archived", "archived"));
  const res = await submit(body);
  expect(res.status).toBe(409);
  expect(res.body.details).toEqual(["archived", "repo-only"]);
  expect(writes).toEqual([]);
});

it("goes ahead when removals are confirmed", async () => {
  mainFile = projectsToTypeScript([row("live"), row("repo-only")]);
  expect(await submit({ confirmRemovals: true })).toMatchObject({ status: 200, body: { result: "opened" } });
});

it("answers 502 without internals when GitHub fails", async () => {
  pullFails = true;
  const failedPull = await submit();
  expect(failedPull.status).toBe(502);
  writes = [];
  mainFile = null;
  const failedRead = await submit({ confirmRemovals: true });
  expect(failedRead.status).toBe(502);
  expect(writes).toEqual([]);
  expect(JSON.stringify([failedPull.body, failedRead.body])).not.toContain("GitHub API");
});

it("requires a token and a known type", async () => {
  expect((await submit({}, { auth: "Bearer nope" })).status).toBe(401);
  expect((await submit({}, { type: "nope" })).status).toBe(400);
  expect(writes).toEqual([]);
});
