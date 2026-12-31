import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import jwt from "jsonwebtoken";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { ContentType } from "../../src/lib/admin/content.ts";
import { validateContent } from "../../src/lib/admin/validation.ts";
import { REPO } from "../scripts/contentDb.js";
import { CONTENT_TYPES } from "../scripts/contentDiff.js";
import { itemToRow } from "../scripts/contentImport.js";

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
const URLS = [
  "https://example.org/a",
  "/lab",
  "None",
  "http://example.org",
  "file:///a",
  "//example.org",
  "javascript:alert(1)",
  "https:example.org",
  "   ",
  "",
  null,
  undefined,
  5,
];
const YEARS = [2026, 1900, 1899, 2100, 2101, 0, -1, 2026.5, "2026", "", null, undefined];
const LISTS = [[], ["a"], ["a", 1], "a", null, undefined];

/** Values tried one field at a time on an otherwise valid item. */
const CASES: Record<ContentType, Record<string, unknown[]>> = {
  news: {
    news_id: SLUGS,
    date: ["2026-12-31", "2026/12/31", "2026-1-1", "2028-02-29", "2026-02-29", "2026-02-30", "2026-13-45", "2026-00-10", "0000-01-01", "31-12-2026", "", null, undefined, 20261231],
    category: ["Publication", "Research Update", "Project", "Announcement", "Event", "event", "", null, undefined],
    title: [...TEXTS, "a".repeat(200), "a".repeat(201)],
    summary: [...TEXTS, "a".repeat(500), "a".repeat(501)],
    content: OPTIONAL_TEXTS,
    cover_image_url: URLS,
    related_project_id: OPTIONAL_TEXTS,
    related_publication_id: OPTIONAL_TEXTS,
    external_url: URLS,
  },
  projects: {
    project_id: SLUGS,
    title: [...TEXTS, "a".repeat(201)],
    year: YEARS,
    project_status: ["Active", "Completed", "On Hold", "Paused", "", null, undefined],
    summary: [...TEXTS, "a".repeat(501)],
    cover_image_url: URLS,
    technologies: LISTS,
    research_areas: LISTS,
  },
  people: {
    person_id: SLUGS,
    name: TEXTS,
    roles: LISTS,
    biography: OPTIONAL_TEXTS,
    research_interests: LISTS,
    avatar_url: URLS,
    email: ["a@example.org", "None", "a@b", "a b@example.org", "", null, undefined, 5],
    github_url: URLS,
    scholar_url: URLS,
    linkedin_url: URLS,
    orcid: OPTIONAL_TEXTS,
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
    venue: OPTIONAL_TEXTS,
    abstract: OPTIONAL_TEXTS,
    pdf_url: URLS,
    doi: URLS,
    code_url: URLS,
    bibtex: OPTIONAL_TEXTS,
    authors: LISTS,
    keywords: LISTS,
    research_areas: LISTS,
  },
};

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

describe("rules both sides enforce", () => {
  it.each<[ContentType, string, unknown[]]>([
    ["news", "date", ["2026-13-45", "2026-02-30", "2026-02-29", "0000-01-01"]],
    ["news", "external_url", ["None", "file:///a", "http://example.org"]],
    ["projects", "year", [0, 1899, 2101, "", null]],
    ["people", "email", ["None", "a@b"]],
    ["publications", "year", [0, 1899, 2101, "", null]],
    ["publications", "doi", ["10.1000/xyz"]],
  ])("rejects bad %s.%s", async (type, key, values) => {
    for (const value of values) {
      const body = { ...VALID[type], [key]: value };
      expect(formErrors(type, body), JSON.stringify(value)).toEqual([key]);
      expect(await serverErrors(type, body), JSON.stringify(value)).toEqual([key]);
    }
  });
});

describe("what src/data/*.ts holds today stays valid", () => {
  const entries = CONTENT_TYPES.flatMap((type) => REPO[type].map((item) => [type, item.slug, item] as const));

  it.each(entries)("%s: %s", async (type, _slug, item) => {
    const row = itemToRow(type, item);
    expect(formErrors(type, row)).toEqual([]);
    expect(await serverErrors(type, row)).toEqual([]);
  });
});
