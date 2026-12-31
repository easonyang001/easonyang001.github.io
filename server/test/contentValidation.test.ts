import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import jwt from "jsonwebtoken";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { ContentType } from "../../src/lib/admin/content.ts";
import { validateContent } from "../../src/lib/admin/validation.ts";

// Runs the same bodies through the admin form's validator and the real POST
// route. No database: fetch is replaced and only answers the insert.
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

type Body = Record<string, unknown>;

const VALID: Record<ContentType, Body> = {
  news: {
    news_id: "an-item",
    date: "2026-12-31",
    category: "Event",
    title: "Title",
    summary: "Summary",
    content: "<p>Text</p>",
    cover_image_url: "https://example.org/a.png",
    related_project_id: "a-project",
    related_publication_id: null,
    external_url: "https://example.org",
  },
  projects: {
    project_id: "a-project",
    title: "Title",
    year: 2026,
    project_status: "Active",
    summary: "Summary",
    cover_image_url: null,
    technologies: ["Python"],
    research_areas: [],
  },
  people: {
    person_id: "a-person",
    name: "Name",
    roles: ["Role"],
    biography: "Text",
    research_interests: [],
    avatar_url: null,
    email: "a@example.org",
    github_url: "https://example.org",
    scholar_url: "",
    linkedin_url: null,
    orcid: null,
    location_country: "Taiwan",
    location_city: null,
  },
  publications: {
    pub_id: "a-paper",
    title: "Title",
    authors: ["Name"],
    year: 2026,
    venue: null,
    pub_type: "Preprint",
    pub_status: "Preprint",
    abstract: null,
    keywords: [],
    research_areas: [],
    pdf_url: "https://example.org/a.pdf",
    doi: null,
    code_url: null,
    bibtex: null,
  },
};

const SLUGS = ["a-1", "", " ", "Upper", "a b", "a_b", "a\n", null, undefined, 5];
const TEXTS = ["a", "", "   ", null, undefined, 5];
const OPTIONAL_TEXTS = ["a", "", null, undefined, 5];
const EMPTY_OR_NOT_TEXT = ["", null, undefined, 5];
const YEARS = [2026, 0, -1, 2026.5, "2026", "", null, undefined];
const LISTS = [[], ["a"], ["a", 1], "a", null, undefined];

/** Values tried one field at a time on an otherwise valid item. */
const CASES: Record<ContentType, Record<string, unknown[]>> = {
  news: {
    news_id: SLUGS,
    date: ["2026-12-31", "2026/12/31", "2026-1-1", "31-12-2026", "", null, undefined, 20261231],
    category: ["Publication", "Research Update", "Project", "Announcement", "Event", "event", "", null, undefined],
    title: [...TEXTS, "a".repeat(200), "a".repeat(201)],
    summary: [...TEXTS, "a".repeat(500), "a".repeat(501)],
    content: OPTIONAL_TEXTS,
    cover_image_url: EMPTY_OR_NOT_TEXT,
    related_project_id: OPTIONAL_TEXTS,
    related_publication_id: OPTIONAL_TEXTS,
    external_url: EMPTY_OR_NOT_TEXT,
  },
  projects: {
    project_id: SLUGS,
    title: [...TEXTS, "a".repeat(201)],
    year: YEARS,
    project_status: ["Active", "Completed", "On Hold", "Paused", "", null, undefined],
    summary: [...TEXTS, "a".repeat(501)],
    cover_image_url: EMPTY_OR_NOT_TEXT,
    technologies: LISTS,
    research_areas: LISTS,
  },
  people: {
    person_id: SLUGS,
    name: TEXTS,
    roles: LISTS,
    biography: OPTIONAL_TEXTS,
    research_interests: LISTS,
    email: EMPTY_OR_NOT_TEXT,
    location_country: OPTIONAL_TEXTS,
    location_city: OPTIONAL_TEXTS,
  },
  publications: {
    pub_id: SLUGS,
    title: TEXTS,
    year: YEARS,
    pub_type: [
      "Journal Article",
      "Conference Paper",
      "Full Paper",
      "Poster",
      "Workshop Paper",
      "Oral Presentation",
      "Preprint",
      "Research Note",
      "Book",
      "",
      null,
      undefined,
    ],
    pub_status: ["Published", "Under Review", "Accepted", "Preprint", "Draft", "", null, undefined],
    authors: LISTS,
    keywords: LISTS,
    research_areas: LISTS,
  },
};

/**
 * Values the form rejects but the server still accepts. If the server gains
 * one of these rules, this list fails: move the case up to CASES.
 */
const FORM_ONLY: [ContentType, string, unknown[]][] = [
  ["news", "external_url", ["None", "file:///a", "http://example.org"]],
  ["news", "cover_image_url", ["None"]],
  ["projects", "cover_image_url", ["None"]],
  ["people", "avatar_url", ["None"]],
  ["people", "github_url", ["None"]],
  ["people", "scholar_url", ["None"]],
  ["people", "linkedin_url", ["None"]],
  ["people", "email", ["None"]],
  ["publications", "pdf_url", ["None", "file:///a", "http://example.org"]],
  ["publications", "doi", ["None"]],
  ["publications", "code_url", ["None"]],
];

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
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/content`;
}, 60_000);
afterAll(() => new Promise((resolve) => server.close(resolve)));

beforeEach(() => {
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = new URL(input instanceof Request ? input.url : input);
    if (url.origin !== env.SUPABASE_URL || init.method !== "POST") throw new Error(`Unexpected request: ${url}`);
    return new Response("{}", { status: 201, headers: { "Content-Type": "application/json" } });
  });
});
afterEach(() => vi.unstubAllGlobals());

/** The fields the server complains about; empty when it accepts the body. */
async function serverErrors(type: ContentType, body: Body): Promise<string[]> {
  const res = await realFetch(`${base}/${type}/drafts`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (res.status === 201) return [];
  expect(res.status).toBe(400);
  const { details } = (await res.json()) as { details: string[] };
  return details.map((message) => message.split(" ")[0]).sort();
}

const formErrors = (type: ContentType, body: Body) => Object.keys(validateContent(type, body)).sort();

describe.each(Object.keys(VALID) as ContentType[])("%s: form and server validation agree", (type) => {
  it("accepts a valid item", async () => {
    expect(formErrors(type, VALID[type])).toEqual([]);
    expect(await serverErrors(type, VALID[type])).toEqual([]);
  });

  it("rejects an empty body for the same fields", async () => {
    expect(formErrors(type, {})).toEqual(await serverErrors(type, {}));
    expect(formErrors(type, {})).not.toEqual([]);
  });

  it.each(Object.entries(CASES[type]))("%s", async (key, values) => {
    for (const value of values) {
      const body = { ...VALID[type], [key]: value };
      expect(formErrors(type, body), `${key} = ${JSON.stringify(value)}`).toEqual(await serverErrors(type, body));
    }
  });
});

describe("format rules only the form has", () => {
  it.each(FORM_ONLY)("%s.%s", async (type, key, values) => {
    for (const value of values) {
      const body = { ...VALID[type], [key]: value };
      expect(formErrors(type, body)).toEqual([key]);
      expect(await serverErrors(type, body)).toEqual([]);
    }
  });
});
