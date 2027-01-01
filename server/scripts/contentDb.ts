import { news } from "../../src/data/news.js";
import { people } from "../../src/data/people.js";
import { projects } from "../../src/data/projects.js";
import { publications } from "../../src/data/publications.js";
import type { ContentItem, ContentType, DbRow } from "../src/contentDiff.js";

/** What diff-content.ts and import-content.ts both read: the repo data files and the content_* tables. */

export const REPO = { news, publications, projects, people } as unknown as Record<ContentType, ContentItem[]>;

export const TABLES: Record<ContentType, string> = {
  news: "content_news",
  publications: "content_publications",
  projects: "content_projects",
  people: "content_people",
};

/** The part of pg.Client these scripts use, so tests can pass a fake. */
export interface Queryable {
  query(text: string, values?: unknown[]): Promise<{ rows: Record<string, unknown>[] }>;
}

export async function readRows(client: Queryable, type: ContentType): Promise<DbRow[]> {
  // row_to_json keeps dates as "YYYY-MM-DD", the same shape the API sees.
  const { rows } = await client.query(`SELECT row_to_json(t) AS row FROM ${TABLES[type]} t ORDER BY created_at DESC`);
  return rows.map((r) => r.row as DbRow);
}
