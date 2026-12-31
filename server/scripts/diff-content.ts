import "dotenv/config";
import pg from "pg";
import { news } from "../../src/data/news.js";
import { people } from "../../src/data/people.js";
import { projects } from "../../src/data/projects.js";
import { publications } from "../../src/data/publications.js";
import {
  CONTENT_TYPES,
  diffContent,
  formatDiff,
  isInSync,
  type ContentItem,
  type ContentType,
  type DbRow,
} from "./contentDiff.js";

// Read-only: compares src/data/*.ts with the content_* tables and prints the
// result. Uses its own connection instead of src/db.ts so everything runs in a
// READ ONLY transaction, where Postgres rejects any write.

const REPO: Record<ContentType, unknown[]> = { news, publications, projects, people };

const TABLES: Record<ContentType, string> = {
  news: "content_news",
  publications: "content_publications",
  projects: "content_projects",
  people: "content_people",
};

async function main() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    console.error("缺少環境變數 DATABASE_URL，未連線。請在 server/.env 設定後再執行（見 server/README.md）。");
    process.exitCode = 1;
    return;
  }

  const client = new pg.Client({
    connectionString,
    ssl: { rejectUnauthorized: false },
    connectionTimeoutMillis: 15_000,
  });
  try {
    await client.connect();
    await client.query("BEGIN TRANSACTION READ ONLY");
    let inSync = true;
    for (const type of CONTENT_TYPES) {
      // row_to_json keeps dates as "YYYY-MM-DD", the same shape the API sees.
      const { rows } = await client.query<{ row: DbRow }>(
        `SELECT row_to_json(t) AS row FROM ${TABLES[type]} t ORDER BY created_at DESC`
      );
      const diff = diffContent(type, REPO[type] as ContentItem[], rows.map((r) => r.row));
      inSync &&= isInSync(diff);
      console.log(`${formatDiff(diff)}\n`);
    }
    await client.query("ROLLBACK");
    console.log(inSync ? "四個類型都無差異。" : "有差異，請先處理再從後台發布。未寫入任何資料。");
  } finally {
    await client.end().catch(() => {});
  }
}

main().catch((err: unknown) => {
  // Message only: the full error object can carry connection details.
  const { code, message } = err as { code?: string; message?: string };
  console.error(`比對失敗${code ? `（${code}）` : ""}：${message || "無法連線到資料庫"}`);
  process.exitCode = 1;
});
