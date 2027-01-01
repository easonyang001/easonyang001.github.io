import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import jwt from "jsonwebtoken";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { REPO } from "../scripts/contentDb.js";
import { briefToEntries } from "../src/newsEntries.js";
import { LANGUAGES, type WeeklyBrief } from "../src/weeklyBrief.js";

// Saves through the real routes. No database: fetch is replaced and echoes the row.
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

const section = '[SAMPLE] **Text** with a [link](https://example.org/a?b=1&c=2 "Title"), "quotes" and $a < b$.\n\n| A | B |\n|---|---|\n| 1 | 2 |';
const BRIEF = {
  format: "mrama-weekly-brief-v1",
  contentType: "markdown",
  translations: Object.fromEntries(
    LANGUAGES.map((language) => [
      language,
      {
        title: "[SAMPLE] A & B",
        summary: "[SAMPLE] 1 < 2",
        questionTitle: "[SAMPLE]?",
        sections: { weeklyNews: section, selectedPapers: section, literatureDeepDive: section },
        conceptOfTheWeek: section,
      },
    ]),
  ),
} as unknown as WeeklyBrief;
const [weekly, deepDive] = (
  await briefToEntries({ id: "0a1b2c3d-0000", week_label: "2026-W01" }, BRIEF, "2026-01-01")
).map((entry) => entry.content!);

const realFetch = globalThis.fetch;
const token = jwt.sign({ sub: "1", username: "tester" }, env.JWT_SECRET);
let server: Server;
let base: string;
let written: Record<string, unknown>[];

beforeAll(async () => {
  const { contentRouter } = await import("../src/routes/content.js");
  const app = express().use(express.json({ limit: "1mb" })).use("/api/content", contentRouter);
  await new Promise<void>((resolve) => {
    server = app.listen(0, "127.0.0.1", resolve);
  });
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/content/news/drafts`;
}, 60_000);
afterAll(() => new Promise((resolve) => server.close(resolve)));

beforeEach(() => {
  written = [];
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = new URL(input instanceof Request ? input.url : input);
    if (url.origin !== env.SUPABASE_URL) throw new Error(`Unexpected request: ${url}`);
    if (url.pathname === "/rest/v1/admin_audit_log") return new Response(null, { status: 201 });
    if (init.method === "PATCH" || init.method === "POST") written.push(JSON.parse(String(init.body)));
    return Response.json(init.method === "POST" ? {} : [{}]);
  });
});
afterEach(() => vi.unstubAllGlobals());

const save = (content: string, method = "PUT") =>
  realFetch(method === "PUT" ? `${base}/abc` : base, {
    method,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      news_id: "a",
      date: "2026-01-01",
      category: "Research Update",
      title: "[SAMPLE]",
      summary: "[SAMPLE]",
      content,
    }),
  });

describe("saving a structured News entry", () => {
  const live = REPO.news
    .filter((item) => String(item.content).startsWith("{"))
    .map((item) => [item.slug, item.content as string] as const);

  it.each([["weekly brief", weekly], ["deep dive", deepDive], ["indented brief", JSON.stringify(JSON.parse(weekly), null, 2)], ...live])(
    "stores an unchanged %s byte for byte",
    async (_name, content) => {
      for (const method of ["PUT", "POST"]) expect((await save(content, method)).ok).toBe(true);
      expect(written.map((row) => row.content)).toEqual([content, content]);
      expect(content).toContain("href=");
    },
  );

  it.each([
    ["weekly brief section", weekly, (t: any) => [t.sections, "selectedPapers"]],
    ["weekly brief concept", weekly, (t: any) => [t, "conceptOfTheWeek"]],
    ["deep dive", deepDive, (t: any) => [t, "content"]],
  ] as const)("removes a script from a %s and nothing else", async (_name, content, locate) => {
    for (const language of LANGUAGES) {
      written = [];
      const document = JSON.parse(content);
      const [holder, key] = locate(document.translations[language]);
      holder[key] += '<script>alert(1)</script><img src="x" onerror="alert(1)">';
      expect((await save(JSON.stringify(document))).status).toBe(200);
      expect(written[0].content).toBe(content);
    }
  });

  it.each([
    ["broken JSON", weekly.slice(0, -1)],
    ["broken JSON after a space", ` ${deepDive.slice(0, -1)}`],
    ["an unknown format", '{"format":"other","contentType":"html"}'],
    ["a deep dive without translations", '{"format":"mrama-deep-dive-v1","contentType":"html"}'],
    ["a deep dive without French", deepDive.replace('"fr":', '"de":')],
    ["a brief without a section", weekly.replace('"selectedPapers":', '"other":')],
    ["a markdown brief", JSON.stringify(BRIEF)],
    ["a field that holds only a script", JSON.stringify({ ...JSON.parse(deepDive), translations: { ...JSON.parse(deepDive).translations, en: { title: "a", summary: "a", content: "<script>1</script>" } } })],
  ])("refuses %s", async (_name, content) => {
    const res = await save(content);
    expect(res.status).toBe(400);
    expect(((await res.json()) as { details: string[] }).details).toEqual([expect.stringContaining("格式不正確")]);
    expect(written).toEqual([]);
  });

  it("still sanitizes ordinary HTML", async () => {
    await save("<p>Text</p><script>alert(1)</script>");
    expect(written[0].content).toBe("<p>Text</p>");
  });
});
