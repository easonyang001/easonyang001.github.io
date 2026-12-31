import type { NewsRow, PersonRow, ProjectRow, PublicationRow } from "../src/contentConverters.js";
import { initialsOf } from "../src/contentConverters.js";

/**
 * Pure comparison between src/data/*.ts and the content_* tables. No I/O.
 *
 * Rows are first mapped to exactly what publishing would write to the repo
 * (see contentConverters.ts; contentDiff.test.ts keeps the two aligned), so a
 * reported difference is a change the next publish would make.
 */

export const CONTENT_TYPES = ["news", "publications", "projects", "people"] as const;
export type ContentType = (typeof CONTENT_TYPES)[number];

export type ContentItem = { slug: string } & Record<string, unknown>;
export type DbRow = Record<string, unknown> & { status: string };

export interface FieldDiff {
  field: string;
  repo: unknown;
  db: unknown;
}

export interface ContentDiff {
  type: ContentType;
  repoCount: number;
  dbCount: number;
  onlyInRepo: string[];
  onlyInDb: { slug: string; dbStatus: string }[];
  /** In both places, but different -- or not "published", so publishing would drop it. */
  different: { slug: string; dbStatus: string; fields: FieldDiff[] }[];
}

const orNull = (value: string | null | undefined): string | null => value || null;

const TO_ITEM: Record<ContentType, (row: DbRow) => ContentItem> = {
  news: (row) => {
    const r = row as unknown as NewsRow;
    return {
      slug: r.news_id,
      date: r.date,
      category: r.category,
      title: r.title,
      summary: r.summary,
      content: orNull(r.content),
      coverImageUrl: orNull(r.cover_image_url),
      relatedProjectSlug: orNull(r.related_project_id),
      relatedPublicationSlug: orNull(r.related_publication_id),
      externalUrl: orNull(r.external_url),
    };
  },
  publications: (row) => {
    const r = row as unknown as PublicationRow;
    return {
      slug: r.pub_id,
      title: r.title,
      authors: r.authors ?? [],
      year: r.year,
      venue: orNull(r.venue),
      type: r.pub_type,
      status: r.pub_status,
      abstract: r.abstract ?? "",
      keywords: r.keywords ?? [],
      researchAreas: r.research_areas ?? [],
      pdfUrl: orNull(r.pdf_url),
      doiUrl: orNull(r.doi),
      codeUrl: orNull(r.code_url),
      bibtex: orNull(r.bibtex),
    };
  },
  projects: (row) => {
    const r = row as unknown as ProjectRow;
    return {
      slug: r.project_id,
      title: r.title,
      year: r.year,
      status: r.project_status,
      summary: r.summary,
      coverImageUrl: orNull(r.cover_image_url),
      technologies: r.technologies ?? [],
      researchAreas: r.research_areas ?? [],
      // No database column: publishing always writes null.
      readMoreUrl: null,
    };
  },
  people: (row) => {
    const r = row as unknown as PersonRow;
    return {
      slug: r.person_id,
      name: r.name,
      roles: r.roles ?? [],
      biography: orNull(r.biography),
      researchInterests: r.research_interests ?? [],
      avatarUrl: orNull(r.avatar_url),
      avatarInitials: initialsOf(r.name),
      email: orNull(r.email),
      githubUrl: orNull(r.github_url),
      scholarUrl: orNull(r.scholar_url),
      linkedinUrl: orNull(r.linkedin_url),
      orcid: orNull(r.orcid),
      locationCountry: orNull(r.location_country),
      locationCity: orNull(r.location_city),
    };
  },
};

export function rowToItem(type: ContentType, row: DbRow): ContentItem {
  return TO_ITEM[type](row);
}

function diffFields(repo: ContentItem, db: ContentItem): FieldDiff[] {
  const fields = new Set([...Object.keys(repo), ...Object.keys(db)]);
  return [...fields]
    .filter((f) => JSON.stringify(repo[f] ?? null) !== JSON.stringify(db[f] ?? null))
    .map((field) => ({ field, repo: repo[field], db: db[field] }));
}

export function diffContent(type: ContentType, repoItems: ContentItem[], rows: DbRow[]): ContentDiff {
  const dbBySlug = new Map(
    rows.map((row) => {
      const item = rowToItem(type, row);
      return [item.slug, { item, dbStatus: row.status }];
    })
  );
  const repoSlugs = new Set(repoItems.map((item) => item.slug));
  const diff: ContentDiff = {
    type,
    repoCount: repoItems.length,
    dbCount: rows.length,
    onlyInRepo: [],
    onlyInDb: [],
    different: [],
  };

  for (const repoItem of repoItems) {
    const match = dbBySlug.get(repoItem.slug);
    if (!match) {
      diff.onlyInRepo.push(repoItem.slug);
      continue;
    }
    const fields = diffFields(repoItem, match.item);
    if (fields.length > 0 || match.dbStatus !== "published") {
      diff.different.push({ slug: repoItem.slug, dbStatus: match.dbStatus, fields });
    }
  }
  for (const [slug, { dbStatus }] of dbBySlug) {
    if (!repoSlugs.has(slug)) diff.onlyInDb.push({ slug, dbStatus });
  }
  return diff;
}

/** Unpublished rows that exist only in the database are normal: publishing ignores them. */
export function isInSync(diff: ContentDiff): boolean {
  return (
    diff.onlyInRepo.length === 0 &&
    diff.different.length === 0 &&
    diff.onlyInDb.every((row) => row.dbStatus !== "published")
  );
}

const EXCERPT = 80;

/** Long values are cut to a window around the first character that differs. */
function excerpt(value: unknown, other: unknown): string {
  const text = JSON.stringify(value ?? null);
  const otherText = JSON.stringify(other ?? null);
  if (text.length <= EXCERPT) return text;
  let i = 0;
  while (i < text.length && text[i] === otherText[i]) i++;
  const start = Math.max(0, Math.min(i - 20, text.length - EXCERPT));
  const end = start + EXCERPT;
  return `${start > 0 ? "…" : ""}${text.slice(start, end)}${end < text.length ? "…" : ""}`;
}

export function formatDiff(diff: ContentDiff): string {
  const lines = [
    `== ${diff.type}（repo ${diff.repoCount} 筆，資料庫 ${diff.dbCount} 筆）：${isInSync(diff) ? "無差異" : "有差異"}`,
  ];
  const section = (title: string, entries: string[]) => {
    lines.push(`  ${title}：${entries.length === 0 ? "無" : entries.length}`);
    lines.push(...entries);
  };
  section("只在 repo", diff.onlyInRepo.map((slug) => `    - ${slug}`));
  section("只在資料庫", diff.onlyInDb.map((row) => `    - ${row.slug} [${row.dbStatus}]`));
  section(
    "兩邊不同",
    diff.different.map(({ slug, dbStatus, fields }) =>
      [
        `    - ${slug} [${dbStatus}]`,
        ...(dbStatus === "published" ? [] : ["        資料庫狀態不是 published，發布時會從 repo 移除"]),
        ...fields.flatMap((f) => [
          `        ${f.field}`,
          `          repo:   ${excerpt(f.repo, f.db)}`,
          `          資料庫: ${excerpt(f.db, f.repo)}`,
        ]),
      ].join("\n")
    )
  );
  return lines.join("\n");
}
