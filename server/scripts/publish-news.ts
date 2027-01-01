import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { createClient } from "@supabase/supabase-js";
import { publishNews } from "./publishNews.js";

// Publishes one weekly news draft; see "Publish a weekly draft" in
// server/README.md. Never touches the database unless --apply is given.
// Deliberately does not read server/.env: the workflow passes what it needs.

const REQUIRED_ENV = ["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "NEWS_DRAFT_ID"] as const;
const UUID_RE = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

async function main() {
  const { values } = parseArgs({ options: { apply: { type: "boolean", default: false } } });

  const missing = REQUIRED_ENV.filter((name) => !process.env[name]);
  if (missing.length > 0) throw new Error(`缺少環境變數 ${missing.join("、")}，未連線`);
  const [url, key, draftId] = REQUIRED_ENV.map((name) => process.env[name]!);
  if (!UUID_RE.test(draftId)) throw new Error("NEWS_DRAFT_ID 不是有效的草稿 id，未連線");

  await publishNews(createClient(url, key, { auth: { persistSession: false } }), {
    draftId,
    newsFile: fileURLToPath(new URL("../../src/data/news.ts", import.meta.url)),
    apply: values.apply,
    log: console.log,
  });
}

main().catch((err: unknown) => {
  const message = `發布失敗：${err instanceof Error ? err.message : String(err)}`;
  console.error(message);
  // Workflow commands are one line; %0A is how they carry a line break.
  if (process.env.GITHUB_ACTIONS) console.log(`::error::${message.replace(/%/g, "%25").replace(/\r?\n/g, "%0A")}`);
  process.exitCode = 1;
});
