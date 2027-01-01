import { describe, expect, it } from "vitest";
import {
  newsToTypeScript,
  peopleToTypeScript,
  projectsToTypeScript,
  publicationsToTypeScript,
} from "../src/contentConverters.js";
import { CONTENT_TYPES, diffContent, formatDiff, isInSync, rowToItem, type ContentType, type DbRow } from "../src/contentDiff.js";

const ROWS: Record<ContentType, DbRow> = {
  news: {
    status: "published",
    news_id: "sample-news",
    date: "2026-01-02",
    category: "Announcement",
    title: '[SAMPLE] "Quoted" title',
    summary: "Line one\nline two",
    content: "<p>a \\ b</p>",
    cover_image_url: "",
    related_project_id: null,
    related_publication_id: null,
    external_url: "https://example.com",
  },
  publications: {
    status: "published",
    pub_id: "sample-publication",
    title: "[SAMPLE] Publication",
    authors: ["Author A", "Author B"],
    year: 2026,
    venue: null,
    pub_type: "Poster",
    pub_status: "Accepted",
    abstract: null,
    keywords: [],
    research_areas: ["optimization"],
    pdf_url: "https://example.com/a.pdf",
    doi: null,
    code_url: "",
    bibtex: null,
  },
  projects: {
    status: "published",
    project_id: "sample-project",
    title: "[SAMPLE] Project",
    year: 2025,
    project_status: "On Hold",
    summary: "Summary",
    cover_image_url: null,
    technologies: ["A"],
    research_areas: [],
  },
  people: {
    status: "published",
    person_id: "sample-person",
    name: "Sample Test Person",
    roles: ["Member"],
    biography: null,
    research_interests: ["A", "B"],
    avatar_url: null,
    email: "",
    github_url: null,
    scholar_url: null,
    linkedin_url: null,
    orcid: null,
    location_country: "Taiwan",
    location_city: null,
  },
};

const CONVERTERS = {
  news: newsToTypeScript,
  publications: publicationsToTypeScript,
  projects: projectsToTypeScript,
  people: peopleToTypeScript,
} as unknown as Record<ContentType, (rows: DbRow[]) => string>;

/** Evaluates the array literal in a generated data file (fixtures only). */
function evaluateGenerated(source: string): unknown {
  return new Function(`return ${source.slice(source.indexOf("] = [") + 4).trim()}`)();
}

describe.each(CONTENT_TYPES)("%s", (type) => {
  const row = ROWS[type];
  const item = rowToItem(type, row);

  it("maps rows to exactly what publishing writes", () => {
    expect(evaluateGenerated(CONVERTERS[type]([row]))).toEqual([item]);
  });

  it("reports nothing when both sides match", () => {
    const diff = diffContent(type, [item], [row]);
    expect(diff).toMatchObject({ onlyInRepo: [], onlyInDb: [], different: [] });
    expect(isInSync(diff)).toBe(true);
    expect(formatDiff(diff)).toContain("無差異");
  });

  it("separates only-in-repo, only-in-database and different", () => {
    const changed = { ...item, slug: "changed" };
    const idColumn = Object.keys(row)[1];
    const titleColumn = type === "people" ? "name" : "title";
    const diff = diffContent(
      type,
      [{ ...item, slug: "repo-only" }, changed],
      [
        { ...row, [idColumn]: "changed", [titleColumn]: "Sample Tested Person" },
        { ...row, [idColumn]: "db-only" },
      ]
    );
    expect(diff.onlyInRepo).toEqual(["repo-only"]);
    expect(diff.onlyInDb).toEqual([{ slug: "db-only", dbStatus: "published" }]);
    expect(diff.different).toEqual([
      {
        slug: "changed",
        dbStatus: "published",
        fields: [{ field: titleColumn, repo: item[titleColumn], db: "Sample Tested Person" }],
      },
    ]);
    expect(isInSync(diff)).toBe(false);
  });
});

describe("row status", () => {
  const row = ROWS.projects;
  const item = rowToItem("projects", row);

  it("lists database-only drafts without counting them as a difference", () => {
    const diff = diffContent("projects", [], [{ ...row, status: "draft" }]);
    expect(diff.onlyInDb).toEqual([{ slug: "sample-project", dbStatus: "draft" }]);
    expect(isInSync(diff)).toBe(true);
  });

  it("flags a repo entry whose row is not published, even when the fields match", () => {
    const diff = diffContent("projects", [item], [{ ...row, status: "archived" }]);
    expect(diff.different).toEqual([{ slug: "sample-project", dbStatus: "archived", fields: [] }]);
    expect(isInSync(diff)).toBe(false);
    expect(formatDiff(diff)).toContain("發布時會從 repo 移除");
  });
});

it("treats array order as a difference and a missing optional field as null", () => {
  const item = rowToItem("people", ROWS.people);
  const { orcid: _orcid, ...withoutOrcid } = item;
  const repo = { ...withoutOrcid, slug: item.slug, researchInterests: ["B", "A"] };
  const [entry] = diffContent("people", [repo], [ROWS.people]).different;
  expect(entry.fields.map((f) => f.field)).toEqual(["researchInterests"]);
});

it("shortens long values around the first difference", () => {
  const long = "x".repeat(500);
  const item = { ...rowToItem("news", ROWS.news), content: `${long}REPO${long}` };
  const text = formatDiff(diffContent("news", [item], [{ ...ROWS.news, content: `${long}DATA${long}` }]));
  expect(text).toContain("REPO");
  expect(text).toContain("DATA");
  expect(text.length).toBeLessThan(500);
});
