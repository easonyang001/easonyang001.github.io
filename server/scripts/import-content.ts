import "dotenv/config";
import pg from "pg";
import { REPO } from "./contentDb.js";
import { parseApply, runImport } from "./contentImport.js";
import { CONTENT_TYPES, type ContentType } from "../src/contentDiff.js";

// Copies src/data/*.ts into the content_* tables. Dry run by default; --apply writes.
// --skip=projects[,people] leaves those types untouched.

function parseSkip(args: string[]): { rest: string[]; skip: ContentType[] } {
  const skip: ContentType[] = [];
  const rest: string[] = [];
  for (const arg of args) {
    if (!arg.startsWith("--skip=")) {
      rest.push(arg);
      continue;
    }
    for (const name of arg.slice("--skip=".length).split(",").filter(Boolean)) {
      if (!(CONTENT_TYPES as readonly string[]).includes(name)) throw new Error(`--skip 不認得的類型：${name}`);
      skip.push(name as ContentType);
    }
  }
  return { rest, skip };
}

async function main() {
  const { rest, skip } = parseSkip(process.argv.slice(2));
  const apply = parseApply(rest);
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("缺少環境變數 DATABASE_URL，未連線。請在 server/.env 設定後再執行（見 server/README.md）。");
  }

  const client = new pg.Client({
    connectionString,
    ssl: { rejectUnauthorized: false },
    connectionTimeoutMillis: 15_000,
  });
  try {
    await client.connect();
    await runImport(client, { apply, repo: REPO, log: console.log, skip });
  } finally {
    await client.end().catch(() => {});
  }
}

main().catch((err: unknown) => {
  // Message only: the full error object can carry connection details.
  const { code, message } = err as { code?: string; message?: string };
  console.error(`匯入失敗${code ? `（${code}）` : ""}：${message || "無法連線到資料庫"}`);
  process.exitCode = 1;
});
