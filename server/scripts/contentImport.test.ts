import { describe, expect, it } from "vitest";
import {
  newsToTypeScript,
  peopleToTypeScript,
  projectsToTypeScript,
  publicationsToTypeScript,
} from "../src/contentConverters.js";
import { TABLES, type Queryable } from "./contentDb.js";
import { CONTENT_TYPES, type ContentItem, type ContentType, type DbRow } from "../src/contentDiff.js";
import { parseApply, planImport, runImport } from "./contentImport.js";

type Repo = Record<ContentType, ContentItem[]>;

const REPO: Repo = {
  news: ["news-a", "news-b", "news-c"].map((slug) => ({
    slug,
    date: "2026-01-02",
    category: "Announcement",
    title: `[SAMPLE] "${slug}"`,
    summary: "Line one\nline two",
    content: "<p>a \\ b</p>",
    coverImageUrl: null,
    relatedProjectSlug: null,
    relatedPublicationSlug: null,
    externalUrl: "https://example.com",
  })),
  publications: [
    {
      slug: "publication-a",
      title: "[SAMPLE] Publication",
      authors: ["Author A", "Author B"],
      year: 2026,
      venue: null,
      type: "Poster",
      status: "Accepted",
      abstract: "",
      keywords: [],
      researchAreas: ["optimization"],
      pdfUrl: "https://example.com/a.pdf",
      doiUrl: null,
      codeUrl: null,
      bibtex: "@misc{a}",
    },
  ],
  projects: [
    {
      slug: "project-a",
      title: "[SAMPLE] Project",
      year: 2025,
      status: "On Hold",
      summary: "Summary",
      coverImageUrl: null,
      technologies: ["A"],
      researchAreas: [],
      readMoreUrl: null,
    },
  ],
  people: [
    {
      slug: "person-a",
      name: "Sample Person",
      roles: ["Member"],
      biography: null,
      researchInterests: ["A", "B"],
      avatarUrl: null,
      avatarInitials: "SP",
      email: null,
      githubUrl: "https://example.com/gh",
      scholarUrl: null,
      linkedinUrl: null,
      orcid: null,
      locationCountry: "Taiwan",
      locationCity: null,
    },
  ],
};

const CONVERTERS = {
  news: newsToTypeScript,
  publications: publicationsToTypeScript,
  projects: projectsToTypeScript,
  people: peopleToTypeScript,
} as unknown as Record<ContentType, (rows: DbRow[]) => string>;

/** In-memory stand-in that understands only the statements the import issues. */
class FakeDb implements Queryable {
  tables: Record<string, DbRow[]> = Object.fromEntries(Object.values(TABLES).map((t) => [t, []]));
  log: string[] = [];
  /** Constraint name reported as violated by every checked row. */
  rejectWith: string | null = null;
  failOn: RegExp | null = null;
  private snapshot = "";

  async query(text: string, values: unknown[] = []): Promise<{ rows: Record<string, unknown>[] }> {
    this.log.push(text);
    if (this.failOn?.test(text)) throw new Error("fake failure");
    if (text.startsWith("BEGIN")) this.snapshot = JSON.stringify(this.tables);
    else if (text === "ROLLBACK") this.tables = JSON.parse(this.snapshot);
    else if (text.includes("pg_constraint")) {
      return { rows: this.rejectWith ? [{ conname: this.rejectWith, expr: "false" }] : [] };
    } else if (text.includes("jsonb_populate_record")) return { rows: [{ ok: false }] };
    else if (text.startsWith("SELECT row_to_json")) {
      return { rows: this.sorted(/FROM (\w+)/.exec(text)![1]).map((row) => ({ row })) };
    } else if (text.startsWith("INSERT")) {
      const [, table, columns] = /^INSERT INTO (\w+) \(([^)]+)\)/.exec(text)!;
      this.tables[table].push(Object.fromEntries(columns.split(", ").map((c, i) => [c, values[i]])) as DbRow);
    } else if (text.startsWith("UPDATE")) {
      const [, table, set, id] = /^UPDATE (\w+) SET (.+) WHERE (\w+) = \$\d+$/.exec(text)!;
      const row = this.tables[table].find((r) => r[id] === values[values.length - 1])!;
      set.split(", ").forEach((part, i) => (row[part.split(" = ")[0]] = values[i]));
    } else if (!/^(COMMIT|SET LOCAL|LOCK TABLE)/.test(text)) throw new Error(`Unexpected statement: ${text}`);
    return { rows: [] };
  }

  sorted(table: string): DbRow[] {
    return [...this.tables[table]].sort((a, b) => Date.parse(b.created_at as string) - Date.parse(a.created_at as string));
  }

  /** Same steps as PATCH .../publish: published rows, newest first, through the converter. */
  publish(type: ContentType): unknown {
    const source = CONVERTERS[type](this.sorted(TABLES[type]).filter((row) => row.status === "published"));
    return new Function(`return ${source.slice(source.indexOf("] = [") + 4).trim()}`)();
  }

  writes(): string[] {
    return this.log.filter((text) => /^(INSERT|UPDATE|DELETE|TRUNCATE)/.test(text));
  }
}

async function run(db: FakeDb, apply: boolean, repo: Repo = REPO): Promise<string> {
  const output: string[] = [];
  db.log = [];
  await runImport(db, { apply, repo, log: (text) => output.push(text), now: Date.parse("2026-02-01T00:00:00Z") });
  return output.join("\n");
}

async function importedDb(): Promise<FakeDb> {
  const db = new FakeDb();
  await run(db, true);
  return db;
}

describe("runImport", () => {
  it.each(CONTENT_TYPES)("publishing after an import reproduces the repo data: %s", async (type) => {
    expect((await importedDb()).publish(type)).toEqual(REPO[type]);
  });

  it("dry run lists the work in a read-only transaction and writes nothing", async () => {
    const db = new FakeDb();
    const output = await run(db, false);
    expect(db.log[0]).toBe("BEGIN TRANSACTION READ ONLY");
    expect(db.log.at(-1)).toBe("ROLLBACK");
    expect(db.writes()).toEqual([]);
    expect(output).toContain("+ news-a");
    expect(output).toContain("共 6 筆待寫入");
  });

  it("does nothing the second time", async () => {
    const db = await importedDb();
    const before = JSON.stringify(db.tables);
    expect(await run(db, true)).toContain("沒有寫入");
    expect(db.writes()).toEqual([]);
    expect(JSON.stringify(db.tables)).toBe(before);
  });

  it("overwrites only differing columns, republishes, and restores order", async () => {
    const db = await importedDb();
    const [newest, middle, oldest] = db.sorted("content_news");
    newest.title = "Edited";
    middle.status = "archived";
    middle.cover_image_path = "kept.png";
    oldest.created_at = "2026-03-01T00:00:00.123456+00:00";
    await run(db, true);
    expect(db.publish("news")).toEqual(REPO.news);
    expect(middle.cover_image_path).toBe("kept.png");
    await run(db, true);
    expect(db.writes()).toEqual([]);
  });

  it("inserts a missing entry between existing rows without moving them", async () => {
    const db = await importedDb();
    const rows = db.sorted("content_news");
    rows[0].created_at = "2026-01-03T00:00:00+00:00";
    rows[2].created_at = "2026-01-01T00:00:00+00:00";
    db.tables.content_news = [rows[0], rows[2]];
    await run(db, true);
    expect(db.writes()).toHaveLength(1);
    expect(db.publish("news")).toEqual(REPO.news);
  });

  it("keeps rows that exist only in the database and warns about published ones", async () => {
    const db = await importedDb();
    const [row] = db.tables.content_projects;
    db.tables.content_projects.push({ ...row, project_id: "extra" }, { ...row, project_id: "draft", status: "draft" });
    const output = await run(db, true);
    expect(db.tables.content_projects.map((r) => r.project_id)).toEqual(["project-a", "extra", "draft"]);
    expect(db.writes()).toEqual([]);
    expect(output).toMatch(/不在 repo[^\n]*\n {4}- extra/);
  });

  it("rolls everything back when a statement fails", async () => {
    const db = new FakeDb();
    db.failOn = /^INSERT INTO content_people/;
    await expect(run(db, true)).rejects.toThrow("fake failure");
    expect(db.log.at(-1)).toBe("ROLLBACK");
    expect(Object.values(db.tables).flat()).toEqual([]);
  });

  it.each([true, false])("stops before writing when the database would reject a row (apply: %s)", async (apply) => {
    const db = new FakeDb();
    db.rejectWith = "sample_check";
    await expect(run(db, apply)).rejects.toThrow("publications / publication-a：不符合資料庫限制 sample_check");
    expect(db.writes()).toEqual([]);
  });
});

describe("planImport", () => {
  it("reports values publishing cannot reproduce", () => {
    const project = { ...REPO.projects[0], readMoreUrl: "https://example.com/more" };
    const person = { ...REPO.people[0], avatarInitials: "XX" };
    expect(planImport("projects", [project], [], 0).notStorable).toEqual([
      { slug: "project-a", field: "readMoreUrl", repo: "https://example.com/more", published: null },
    ]);
    expect(planImport("people", [person], [], 0).notStorable).toEqual([
      { slug: "person-a", field: "avatarInitials", repo: "XX", published: "SP" },
    ]);
  });

  it("treats an empty optional string as null instead of a permanent difference", async () => {
    const db = await importedDb();
    const item = { ...REPO.news[0], externalUrl: "" };
    db.sorted("content_news")[0].external_url = null;
    const plan = planImport("news", [item, ...REPO.news.slice(1)], db.tables.content_news, 0);
    expect(plan.updates).toEqual([]);
    expect(plan.notStorable).toEqual([]);
  });

  it("refuses duplicate slugs", () => {
    expect(() => planImport("news", [REPO.news[0], REPO.news[0]], [], 0)).toThrow("news-a");
  });
});

it("applies only when --apply is given alone", () => {
  expect(parseApply([])).toBe(false);
  expect(parseApply(["--dry-run"])).toBe(false);
  expect(parseApply(["--apply"])).toBe(true);
  expect(() => parseApply(["--apply", "--dry-run"])).toThrow();
  expect(() => parseApply(["--aply"])).toThrow("--aply");
});
