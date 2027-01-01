import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import jwt from "jsonwebtoken";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { summarizeQaReport } from "../src/newsQaStatus.js";

// No database: fetch is replaced, and any URL the fake doesn't know throws.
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

const PASS = { status: "pass", unsupported_claims: [] };
const ROW = {
  id: "one",
  week_label: "2026-W52",
  title: "[SAMPLE]",
  status: "published",
  created_at: "2026-12-21T01:17:00Z",
  reviewed_at: "2026-12-21T03:00:00Z",
  published_at: "2026-12-21T03:00:00Z",
  qa_report: { "zh-TW": PASS, en: PASS, fr: PASS },
  content_md: "not for the list",
  pr_number: 12,
  pr_url: "https://example.test/pull/12",
} as const;

/** Columns the fake table has. */
let columns: string[];
let failure: string | null;

async function fakeFetch(input: RequestInfo | URL): Promise<Response> {
  const url = new URL(input instanceof Request ? input.url : input);
  if (url.origin !== env.SUPABASE_URL || url.pathname !== "/rest/v1/news_drafts") {
    throw new Error(`Unexpected request in test: ${url}`);
  }
  if (failure) return Response.json({ code: failure, message: "secret database detail" }, { status: 400 });
  const selected = url.searchParams.get("select")!.split(",");
  const missing = selected.find((column) => !columns.includes(column));
  if (missing) return Response.json({ code: "42703", message: `no column ${missing}` }, { status: 400 });
  return Response.json([Object.fromEntries(selected.map((column) => [column, ROW[column as keyof typeof ROW]]))]);
}

const realFetch = globalThis.fetch;
const token = jwt.sign({ sub: "1", username: "tester" }, env.JWT_SECRET);
let server: Server;
let url: string;

beforeAll(async () => {
  const { newsAutomationRouter } = await import("../src/routes/newsAutomation.js");
  const app = express().use("/api/news", newsAutomationRouter);
  await new Promise<void>((resolve) => {
    server = app.listen(0, "127.0.0.1", resolve);
  });
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/news/drafts`;
}, 60_000);
afterAll(() => new Promise((resolve) => server.close(resolve)));

beforeEach(() => {
  vi.stubGlobal("fetch", fakeFetch);
  vi.spyOn(console, "error").mockImplementation(() => {});
  columns = Object.keys(ROW);
  failure = null;
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function list(headers: Record<string, string> = { authorization: `Bearer ${token}` }) {
  const res = await realFetch(url, { headers });
  return { status: res.status, body: await res.json() };
}

describe("GET /drafts", () => {
  const { qa_report: _report, content_md: _content, ...listed } = ROW;

  it("returns the QA result, publish time and pull request, without the report or content", async () => {
    expect(await list()).toEqual({ status: 200, body: [{ ...listed, qa_status: "pass" }] });
  });

  it("still works before migration 013", async () => {
    columns = columns.filter((column) => !column.startsWith("pr_"));
    expect(await list()).toEqual({
      status: 200,
      body: [{ ...listed, qa_status: "pass", pr_number: null, pr_url: null }],
    });
  });

  it("hides database errors", async () => {
    failure = "XX000";
    expect(await list()).toEqual({ status: 502, body: { error: "Failed to load news drafts" } });
  });

  it("requires a session", async () => {
    expect((await list({})).status).toBe(401);
  });
});

describe("summarizeQaReport", () => {
  it.each([
    ["no report", null, "none"],
    ["an empty report", {}, "none"],
    ["every language passing", { "zh-TW": PASS, en: PASS, fr: PASS }, "pass"],
    ["only French missing", { "zh-TW": PASS, en: PASS }, "pass"],
    ["a required language missing", { "zh-TW": PASS, fr: PASS }, "needs_review"],
    ["one language flagged", { "zh-TW": PASS, en: PASS, fr: { ...PASS, status: "needs_review" } }, "needs_review"],
    ["a pass that lists unsupported claims", { "zh-TW": PASS, en: { ...PASS, unsupported_claims: ["x"] } }, "needs_review"],
    ["a malformed entry", { "zh-TW": PASS, en: null }, "needs_review"],
  ])("%s", (_name, report, expected) => {
    expect(summarizeQaReport(report)).toBe(expected);
  });
});
