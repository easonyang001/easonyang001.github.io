import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import jwt from "jsonwebtoken";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { newsToTypeScript, type NewsRow } from "../src/contentConverters.js";
import { extractSlugs } from "../src/publishGuard.js";

// No database and no GitHub: fetch is replaced, and any URL the fake doesn't
// know throws (same approach as contentPublish.test.ts).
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

const FILE_PATH = "src/data/news.ts";
const DRAFT_ID = "0a1b2c3d-0000-0000-0000-000000000000";
const WEEKLY = "weekly-quantum-news-2026-w01-0a1b2c3d";
const DEEP_DIVE = "weekly-quantum-paper-deep-dive-2026-w01-0a1b2c3d";

type Row = NewsRow & { status: string };
let draftExists = true;
let draft: Record<string, unknown>;
/** content_news, newest first. */
let rows: Row[] = [];
/** File on main; null makes GitHub answer 500. */
let mainFile: string | null = null;
/** Content committed to the PR branch, if any. */
let committed: string | null = null;
let pulls = 0;
let upserts = 0;
/** What GitHub says about pull request 1; null makes it answer 500. */
let pull: Record<string, unknown> | null = null;
/** Whether migration 013 has run. */
let hasPrColumns = true;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

async function fakeFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const url = new URL(input instanceof Request ? input.url : input);
  const method = init.method ?? "GET";

  if (url.origin === env.SUPABASE_URL && url.pathname === "/rest/v1/news_drafts") {
    if (method === "GET") return json(draftExists ? [draft] : []);
    if (method === "PATCH") {
      const matches = [...url.searchParams].every(
        ([column, filter]) => !filter.startsWith("eq.") || String(draft[column]) === filter.slice(3)
      );
      if (!matches) return json([]);
      const updates = JSON.parse(String(init.body));
      if (!hasPrColumns && "pr_url" in updates) return json({ code: "PGRST204", message: "no such column" }, 400);
      return json([Object.assign(draft, updates)]);
    }
  }
  if (url.origin === env.SUPABASE_URL && url.pathname === "/rest/v1/content_news") {
    if (method === "GET") {
      expect(url.searchParams.get("status")).toBe("eq.published");
      return json(rows.filter((r) => r.status === "published"));
    }
    if (method === "POST") {
      upserts++;
      const entry = JSON.parse(String(init.body)) as Row;
      rows = [entry, ...rows.filter((r) => r.news_id !== entry.news_id)];
      return new Response(null, { status: 201 });
    }
    if (method === "PATCH") {
      expect(url.searchParams.get("status")).toBe("eq.published");
      const updates = JSON.parse(String(init.body));
      const slugs = url.searchParams.get("news_id")!;
      rows = rows.map((r) => (slugs.includes(r.news_id) && r.status === "published" ? { ...r, ...updates } : r));
      return new Response(null, { status: 204 });
    }
  }
  if (url.origin === "https://api.github.com") {
    if (url.pathname === "/repos/owner/repo/pulls/1") return pull ? json(pull) : json({ message: "boom" }, 500);
    if (mainFile === null) return json({ message: "boom" }, 500);
    const path = url.pathname.replace("/repos/owner/repo/", "");
    if (path === `contents/${FILE_PATH}` && method === "GET") {
      return json({ content: Buffer.from(mainFile).toString("base64"), sha: "file-sha" });
    }
    if (path === `contents/${FILE_PATH}` && method === "PUT") {
      const { content, branch } = JSON.parse(String(init.body));
      expect(branch).toMatch(/^content\/news-/);
      committed = Buffer.from(content, "base64").toString("utf8");
      return json({});
    }
    if (path === "git/ref/heads/main") return json({ object: { sha: "main-sha" } });
    if (path === "git/refs" && method === "POST") return json({});
    if (path === "pulls" && method === "POST") {
      pulls++;
      return json({ html_url: "https://example.test/pr/1", number: 1 });
    }
  }
  throw new Error(`Unexpected request in test: ${method} ${url}`);
}

const row = (slug: string, status = "published"): Row => ({
  status,
  news_id: slug,
  date: "2026-01-01",
  category: "Research Update",
  title: slug,
  summary: slug,
  content: null,
  cover_image_url: null,
  related_project_id: null,
  related_publication_id: null,
  external_url: null,
});

const realFetch = globalThis.fetch;
const token = jwt.sign({ sub: "1", username: "tester" }, env.JWT_SECRET);
let server: Server;
let base: string;
let resetLimit: () => void;

beforeAll(async () => {
  const { newsAutomationRouter } = await import("../src/routes/newsAutomation.js");
  const { publishLimiter } = await import("../src/routes/publishLimiter.js");
  resetLimit = () => publishLimiter.resetKey("1");
  const app = express().use(express.json()).use("/api/news", newsAutomationRouter);
  await new Promise<void>((resolve) => {
    server = app.listen(0, "127.0.0.1", resolve);
  });
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/news/drafts`;
}, 60_000);
afterAll(() => new Promise((resolve) => server.close(resolve)));

beforeEach(() => {
  vi.stubGlobal("fetch", fakeFetch);
  vi.spyOn(console, "error").mockImplementation(() => {});
  // One user approves far more often here than the rate limit allows.
  resetLimit();
  draftExists = true;
  draft = {
    id: DRAFT_ID,
    week_label: "2026-W01",
    title: "Weekly",
    status: "draft",
    content_md: "# Weekly\n\nA summary paragraph.",
  };
  rows = [row("live"), row("old", "archived")];
  mainFile = null;
  committed = null;
  pulls = 0;
  upserts = 0;
  hasPrColumns = true;
  pull = null;
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const onMain = (...slugs: string[]) => {
  mainFile = newsToTypeScript(slugs.map((slug) => row(slug)));
};

async function approve() {
  const res = await realFetch(`${base}/${DRAFT_ID}/approve`, {
    method: "PATCH",
    headers: { authorization: `Bearer ${token}` },
  });
  return { status: res.status, body: await res.json() };
}

function expectNothingWritten() {
  expect(draft.status).toBe("draft");
  expect(upserts).toBe(0);
  expect(committed).toBeNull();
  expect(pulls).toBe(0);
}

/** A weekly brief draft; `extra` is added to every translation. */
function briefDraft(extra: Record<string, unknown> = {}) {
  const sections = { weeklyNews: "News", selectedPapers: "Papers", literatureDeepDive: "First paragraph.\n\nSecond." };
  const translation = { title: "Brief", summary: "Brief summary", sections, ...extra };
  return JSON.stringify({
    format: "mrama-weekly-brief-v1",
    contentType: "markdown",
    translations: { "zh-TW": translation, en: translation, fr: translation },
  });
}

describe("POST /drafts/:id/preview", () => {
  async function preview(body: unknown, authorization = `Bearer ${token}`) {
    const res = await realFetch(`${base}/${DRAFT_ID}/preview`, {
      method: "POST",
      headers: { authorization, "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    return { status: res.status, body: await res.json() };
  }

  const MARKDOWN = "**Bound** $x_i \\geq 2$ <script>alert(1)</script>[bad](javascript:alert(1))";
  const sections = { weeklyNews: MARKDOWN, selectedPapers: "Papers", literatureDeepDive: "Dive" };

  it.each([
    ["a weekly brief", briefDraft({ sections, conceptOfTheWeek: MARKDOWN, deepDiveSummary: "Why" })],
    ["a Markdown article", `# Weekly\n\n${MARKDOWN}`],
  ])("returns what approving publishes, from the text in the request: %s", async (_name, content_md) => {
    const res = await preview({ title: "Edited", content_md });
    expect(res.status).toBe(200);
    expectNothingWritten();
    expect(draft.content_md).not.toBe(content_md);

    onMain("live");
    Object.assign(draft, { title: "Edited", content_md });
    expect((await approve()).status).toBe(200);
    const published = [WEEKLY, DEEP_DIVE].flatMap((slug) => rows.find((r) => r.news_id === slug) ?? []);
    expect(res.body.entries).toEqual(published.map(({ title, summary, content }) => ({ title, summary, content })));
  });

  it("returns sanitized HTML with its formulas for every language", async () => {
    const res = await preview({ title: "Brief", content_md: briefDraft({ sections }) });
    const { contentType, translations } = JSON.parse(res.body.entries[0].content);
    expect(contentType).toBe("html");
    for (const language of ["zh-TW", "en", "fr"]) {
      const html = translations[language].sections.weeklyNews;
      expect(html).toContain("<strong>Bound</strong> $x_i \\geq 2$");
      expect(html).not.toMatch(/script/);
    }
  });

  it("requires a valid token", async () => {
    expect((await preview({ title: "a", content_md: "b" }, "Bearer nope")).status).toBe(401);
  });

  it.each([
    ["no title", { content_md: "text" }],
    ["no content", { title: "a", content_md: " " }],
    ["an invalid brief", { title: "a", content_md: briefDraft({ summary: "" }) }],
  ])("refuses %s", async (_name, body) => {
    expect((await preview(body)).status).toBe(400);
  });

  it("answers 404 for a draft that does not exist", async () => {
    draftExists = false;
    expect((await preview({ title: "a", content_md: "b" })).status).toBe(404);
  });
});

describe("PATCH /drafts/:id/approve", () => {
  it("publishes when nothing on main is removed", async () => {
    onMain("live");
    expect(await approve()).toEqual({ status: 200, body: { prUrl: "https://example.test/pr/1", prNumber: 1 } });
    expect(extractSlugs(committed ?? "")).toEqual([WEEKLY, "live"]);
    expect(draft).toMatchObject({ status: "approved", pr_number: 1, pr_url: "https://example.test/pr/1" });
    expect(draft).not.toHaveProperty("published_at");
    expect((await approve()).status).toBe(409);
    expect(pulls).toBe(1);
  });

  it("marks the draft published before migration 013, when the pull request cannot be tracked", async () => {
    onMain("live");
    hasPrColumns = false;
    expect((await approve()).status).toBe(200);
    expect(draft.status).toBe("published");
    expect(draft.published_at).toEqual(expect.any(String));
    expect(draft).not.toHaveProperty("pr_url");
  });

  it("publishes the weekly brief and its deep dive, matching what is saved", async () => {
    onMain("live");
    draft.content_md = briefDraft();
    expect((await approve()).status).toBe(200);
    expect(extractSlugs(committed ?? "")).toEqual([DEEP_DIVE, WEEKLY, "live"]);
    expect(committed).toBe(newsToTypeScript(rows.filter((r) => r.status === "published")));
  });

  it.each([
    ["uses deepDiveSummary for the deep dive", { deepDiveSummary: " Why it matters. " }, "Why it matters."],
    ["falls back to the weekly summary without deepDiveSummary", {}, "Brief summary"],
  ])("%s", async (_name, extra, expected) => {
    onMain("live");
    draft.content_md = briefDraft(extra);
    expect((await approve()).status).toBe(200);
    const saved = (slug: string) => rows.find((r) => r.news_id === slug);
    expect(saved(DEEP_DIVE)?.summary).toBe(expected);
    expect(saved(DEEP_DIVE)?.content).toContain("First paragraph.");
    expect(saved(WEEKLY)?.summary).toBe("Brief summary");
    expect(saved(WEEKLY)?.content).not.toContain("deepDiveSummary");
  });

  it("publishes the deep dive in every language, in one entry", async () => {
    onMain("live");
    const translation = (name: string, extra = {}) => ({
      title: name,
      summary: `${name} summary`,
      sections: { weeklyNews: "News", selectedPapers: "Papers", literatureDeepDive: `**${name}** $x_i \\geq 2$` },
      ...extra,
    });
    draft.content_md = JSON.stringify({
      format: "mrama-weekly-brief-v1",
      contentType: "markdown",
      translations: {
        "zh-TW": translation("zh", { deepDiveSummary: "zh lead" }),
        en: translation("en", { deepDiveSummary: " en lead " }),
        fr: translation("fr"),
      },
    });
    expect((await approve()).status).toBe(200);

    const saved = rows.find((r) => r.news_id === DEEP_DIVE);
    expect(saved).toMatchObject({ title: "論文精讀｜zh", summary: "zh lead" });
    const html = (name: string) => `<p><strong>${name}</strong> $x_i \\geq 2$</p>\n`;
    expect(JSON.parse(saved?.content ?? "")).toEqual({
      format: "mrama-deep-dive-v1",
      contentType: "html",
      translations: {
        "zh-TW": { title: "論文精讀｜zh", summary: "zh lead", content: html("zh") },
        en: { title: "Paper Deep Dive | en", summary: "en lead", content: html("en") },
        fr: { title: "Analyse approfondie | fr", summary: "fr summary", content: html("fr") },
      },
    });
  });

  it.each([
    ["empty", " "],
    ["too long", "x".repeat(501)],
    ["not text", 1],
  ])("refuses a deepDiveSummary that is %s", async (_name, deepDiveSummary) => {
    onMain("live");
    draft.content_md = briefDraft({ deepDiveSummary });
    const res = await approve();
    expect(res.status).toBe(400);
    expect(res.body.error).toContain("deepDiveSummary");
    expectNothingWritten();
  });

  it("keeps questionTitle in the published brief, and leaves it out when the draft has none", async () => {
    onMain("live");
    const published = () => JSON.parse(rows.find((r) => r.news_id === WEEKLY)?.content ?? "").translations;
    draft.content_md = briefDraft({ questionTitle: " A shorter circuit? " });
    expect((await approve()).status).toBe(200);
    for (const language of ["zh-TW", "en", "fr"]) expect(published()[language].questionTitle).toBe("A shorter circuit?");

    Object.assign(draft, { status: "draft", content_md: briefDraft() });
    expect((await approve()).status).toBe(200);
    expect(published()["zh-TW"]).not.toHaveProperty("questionTitle");
  });

  it.each([
    ["empty", " "],
    ["too long", "x".repeat(61)],
    ["not text", 1],
  ])("refuses a questionTitle that is %s", async (_name, questionTitle) => {
    onMain("live");
    draft.content_md = briefDraft({ questionTitle });
    const res = await approve();
    expect(res.status).toBe(400);
    expect(res.body.error).toContain("questionTitle");
    expectNothingWritten();
  });

  it("replaces the entry left by an earlier failed attempt", async () => {
    onMain("live", WEEKLY);
    rows.push(row(WEEKLY));
    expect((await approve()).status).toBe(200);
    expect(extractSlugs(committed ?? "")).toEqual(["live", WEEKLY]);
    expect(committed).toContain("A summary paragraph.");
  });

  it("refuses when entries on main would disappear", async () => {
    onMain("live", "repo-only", "old");
    const res = await approve();
    expect(res.status).toBe(409);
    expect(res.body.error).toContain("核准後會從網站移除 2 筆");
    expect(res.body.details).toEqual(["repo-only", "old"]);
    expectNothingWritten();
  });

  it.each([
    ["GitHub fails", null],
    ["the file can't be parsed", "export const news = [...others];"],
  ])("does not publish when %s", async (_name, file) => {
    mainFile = file;
    const res = await approve();
    expect(res.status).toBe(502);
    expect(JSON.stringify(res.body)).not.toContain("GitHub API");
    expectNothingWritten();
  });
});

describe("GET /drafts/:id/status", () => {
  const ENDED = "2027-01-03T02:00:00Z";
  const OPEN = { state: "open", merged_at: null, closed_at: null };
  const MERGED = { state: "closed", merged_at: ENDED, closed_at: ENDED };
  const CLOSED = { state: "closed", merged_at: null, closed_at: ENDED };

  async function check(authorization = `Bearer ${token}`) {
    const res = await realFetch(`${base}/${DRAFT_ID}/status`, { headers: { authorization } });
    return { status: res.status, body: await res.json() };
  }
  async function approved() {
    onMain("live");
    draft.content_md = briefDraft();
    expect((await approve()).status).toBe(200);
  }
  const storedStatus = (slug: string) => rows.find((r) => r.news_id === slug)?.status;

  it("leaves the draft approved while the pull request is open", async () => {
    await approved();
    pull = OPEN;
    expect(await check()).toMatchObject({ status: 200, body: { status: "approved", pr_state: "open", pr_number: 1 } });
    expect(draft.status).toBe("approved");
  });

  it("marks the draft published, at the time of the merge", async () => {
    await approved();
    pull = MERGED;
    const { body } = await check();
    expect(body).toMatchObject({ status: "published", published_at: ENDED, pr_state: "merged", reviewed_by: "tester" });
    expect(draft).toMatchObject({ status: "published", published_at: ENDED });
  });

  it("returns the draft to review when the pull request was closed, and keeps its entries off the site", async () => {
    await approved();
    pull = CLOSED;
    const { body } = await check();
    expect(body).toMatchObject({ status: "draft", reviewed_by: null, reviewed_at: null, pr_state: "closed", pr_number: 1 });
    expect([WEEKLY, DEEP_DIVE, "live"].map(storedStatus)).toEqual(["draft", "draft", "published"]);

    // It can be approved again.
    expect((await approve()).status).toBe(200);
    expect(draft.status).toBe("approved");
    expect([WEEKLY, DEEP_DIVE].map(storedStatus)).toEqual(["published", "published"]);
  });

  it("counts a closed pull request as published when another one put its content on main", async () => {
    await approved();
    pull = CLOSED;
    onMain("live", WEEKLY, DEEP_DIVE);
    expect((await check()).body).toMatchObject({ status: "published", published_at: ENDED });
    expect(storedStatus(WEEKLY)).toBe("published");
  });

  it.each([
    ["GitHub fails", null, "live"],
    ["main cannot be read for a closed pull request", CLOSED, null],
  ])("changes nothing when %s", async (_name, answer, main) => {
    await approved();
    pull = answer;
    if (main === null) mainFile = null;
    const res = await check();
    expect(res.status).toBe(502);
    expect(JSON.stringify(res.body)).not.toContain("GitHub API");
    expect(draft.status).toBe("approved");
    expect(storedStatus(WEEKLY)).toBe("published");
  });

  it.each(["draft", "published", "rejected"])("does not ask GitHub about a draft that is %s", async (status) => {
    Object.assign(draft, { status, pr_number: 1 });
    expect(await check()).toMatchObject({ status: 200, body: { status, pr_state: null } });
  });

  it("requires a valid token and an existing draft", async () => {
    expect((await check("Bearer nope")).status).toBe(401);
    draftExists = false;
    expect((await check()).status).toBe(404);
  });
});

describe("PATCH /drafts/:id/reopen", () => {
  const reopen = () =>
    realFetch(`${base}/${DRAFT_ID}/reopen`, { method: "PATCH", headers: { authorization: `Bearer ${token}` } });

  it("returns a rejected draft to review", async () => {
    Object.assign(draft, { status: "rejected", reviewed_by: "tester", reviewed_at: "2027-01-01T00:00:00Z" });
    expect((await reopen()).status).toBe(200);
    expect(draft).toMatchObject({ status: "draft", reviewed_by: null, reviewed_at: null });
  });

  it.each(["draft", "approved", "published"])("refuses a draft that is %s", async (status) => {
    draft.status = status;
    expect((await reopen()).status).toBe(404);
    expect(draft.status).toBe(status);
  });
});
