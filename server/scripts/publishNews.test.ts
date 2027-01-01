import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { newsToTypeScript, type NewsRow } from "../src/contentConverters.js";
import { extractSlugs } from "../src/publishGuard.js";
import { publishNews } from "./publishNews.js";

// The real Supabase client on top of a fake fetch: no network, and any request
// the fake doesn't know throws.

const DRAFT_ID = "0a1b2c3d-0000-0000-0000-000000000000";
const WEEKLY = "weekly-quantum-news-2026-w01-0a1b2c3d";
const DEEP_DIVE = "weekly-quantum-paper-deep-dive-2026-w01-0a1b2c3d";

type Row = NewsRow & { status: string };
let draft: Record<string, unknown> | null;
/** content_news, newest first. */
let rows: Row[];
let writes: string[];
/** Upsert of this slug fails. */
let failOn: string | null;
let dir: string;
let newsFile: string;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

async function fakeFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const url = new URL(input instanceof Request ? input.url : input);
  const request = `${init.method ?? "GET"} ${url.pathname.replace("/rest/v1/", "")}`;
  switch (request) {
    case "GET news_drafts":
      expect(url.searchParams.get("id")).toBe(`eq.${DRAFT_ID}`);
      return json(draft ? [draft] : []);
    case "GET content_news":
      return json(rows);
    case "POST content_news": {
      const entry = JSON.parse(String(init.body)) as Row;
      if (entry.news_id === failOn) return json({ code: "23514", message: "rejected", details: "ROW CONTENT" }, 400);
      writes.push(entry.news_id);
      const index = rows.findIndex((r) => r.news_id === entry.news_id);
      if (index === -1) rows.unshift(entry);
      else rows[index] = entry;
      return new Response(null, { status: 201 });
    }
    case "PATCH news_drafts":
      expect(url.searchParams.get("status")).toBe("eq.draft");
      if (draft?.status !== "draft") return json([]);
      writes.push("draft");
      Object.assign(draft, JSON.parse(String(init.body)));
      return json([{ id: DRAFT_ID }]);
  }
  throw new Error(`Unexpected request in test: ${request}`);
}

const supabase = createClient("http://supabase.test", "test-only-key", {
  auth: { persistSession: false },
  global: { fetch: fakeFetch },
});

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

function brief(extra: Record<string, unknown> = {}, contentType = "markdown") {
  const sections = { weeklyNews: "Energy $x_i \\geq 2$", selectedPapers: "Papers", literatureDeepDive: "**First** paragraph." };
  const translation = { title: "Brief", summary: "Brief summary", deepDiveSummary: "Why it matters.", sections, ...extra };
  return JSON.stringify({
    format: "mrama-weekly-brief-v1",
    contentType,
    translations: { "zh-TW": translation, en: translation, fr: translation },
  });
}

const run = async (apply: boolean, day = "2026-01-05") => {
  const lines: string[] = [];
  const now = new Date(`${day}T23:00:00Z`);
  await publishNews(supabase, { draftId: DRAFT_ID, newsFile, apply, log: (line) => lines.push(line), now });
  return lines.join("\n");
};
const file = () => readFile(newsFile, "utf8");
const onMain = (...slugs: string[]) => writeFile(newsFile, newsToTypeScript(slugs.map((slug) => row(slug))));

async function expectRefused(message: string | RegExp) {
  const before = await file();
  for (const apply of [false, true]) await expect(run(apply)).rejects.toThrow(message);
  expect(writes).toEqual([]);
  expect(await file()).toBe(before);
}

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "publish-news-"));
  newsFile = join(dir, "news.ts");
  await onMain("live");
  draft = { id: DRAFT_ID, week_label: "2026-W01", status: "draft", content_md: brief() };
  rows = [row("live"), row("old", "archived")];
  writes = [];
  failOn = null;
});
afterEach(() => rm(dir, { recursive: true, force: true }));

describe("publishNews", () => {
  it("only writes the file without --apply", async () => {
    expect(await run(false)).toContain("資料庫未更動");
    expect(extractSlugs(await file())).toEqual([DEEP_DIVE, WEEKLY, "live"]);
    expect(writes).toEqual([]);
    expect(draft?.status).toBe("draft");
  });

  it("saves the entries, marks the draft and writes what the database holds", async () => {
    await run(false);
    const preview = await file();
    await run(true);
    expect(writes).toEqual([WEEKLY, DEEP_DIVE, "draft"]);
    expect(draft).toMatchObject({ status: "published", reviewed_by: "automation", published_at: "2026-01-05T23:00:00.000Z" });
    expect(await file()).toBe(preview);
    expect(await file()).toBe(newsToTypeScript(rows.filter((r) => r.status === "published")));

    const saved = (slug: string) => rows.find((r) => r.news_id === slug);
    expect(saved(DEEP_DIVE)).toMatchObject({ date: "2026-01-05", summary: "Why it matters.", title: "論文精讀｜Brief" });
    expect(saved(DEEP_DIVE)?.content).toContain("<strong>First</strong>");
    const weekly = JSON.parse(saved(WEEKLY)?.content ?? "");
    expect(weekly.contentType).toBe("html");
    expect(weekly.translations.en.sections.weeklyNews).toContain("$x_i \\geq 2$");
  });

  it("changes nothing when it runs again, even on another day", async () => {
    await run(true);
    const first = await file();
    writes = [];
    // The PR never landed: the next run starts from a clean checkout of main.
    await onMain("live");
    expect(await run(true, "2026-01-07")).toContain("先前已發布");
    expect(await file()).toBe(first);
    await run(true, "2026-01-07");
    expect(await file()).toBe(first);
    expect(writes).toEqual([]);
  });

  it("finishes a run that failed half way, keeping the date", async () => {
    failOn = DEEP_DIVE;
    const before = await file();
    const error = await run(true).catch((e: Error) => e);
    expect(String(error)).toContain("23514");
    expect(String(error)).not.toContain("ROW CONTENT");
    expect(await file()).toBe(before);
    expect(draft?.status).toBe("draft");

    failOn = null;
    await run(true, "2026-01-07");
    expect(draft?.status).toBe("published");
    expect(rows.filter((r) => r.date === "2026-01-05").map((r) => r.news_id)).toEqual([DEEP_DIVE, WEEKLY]);
    expect(await file()).toBe(newsToTypeScript(rows.filter((r) => r.status === "published")));
  });

  it("names other published rows that would go live too", async () => {
    rows.push(row("waiting"));
    expect(await run(false)).toMatch(/\+ waiting（.*一起上線/);
  });

  it("refuses when entries on the site would disappear", async () => {
    await onMain("live", "repo-only", "old");
    await expectRefused(/移除 2 筆[\s\S]*repo-only[\s\S]*old/);
  });

  it("refuses when the current file can't be read with certainty", async () => {
    await writeFile(newsFile, "export const news = [...others];");
    await expectRefused("not an object literal");
  });

  it.each([
    ["broken JSON", "{ not json", "invalid JSON"],
    ["a missing section", brief({ sections: { weeklyNews: "News" } }), "selectedPapers is missing"],
    ["plain Markdown", "# Weekly", "不是 Markdown 週報格式"],
    ["HTML that was not sanitized here", brief({}, "html"), "不是 Markdown 週報格式"],
  ])("refuses a draft with %s", async (_name, content, message) => {
    draft!.content_md = content;
    await expectRefused(message);
  });

  it.each(["weekly-quantum-news-2026-w01", "weekly-quantum-news-2026-w01-ffffffff"])(
    "refuses when the week already has %s",
    async (slug) => {
      rows.push(row(slug));
      await expectRefused("已有已發布的週報");
    }
  );

  it("refuses to bring back an entry archived in the admin panel", async () => {
    rows.push(row(WEEKLY, "archived"));
    await expectRefused("不重新上線");
  });

  it("refuses a published draft whose entry is gone", async () => {
    draft!.status = "published";
    await expectRefused("content_news 沒有");
  });

  it("refuses a rejected or missing draft", async () => {
    draft!.status = "rejected";
    await expectRefused("rejected");
    draft = null;
    await expectRefused("找不到草稿");
  });
});
