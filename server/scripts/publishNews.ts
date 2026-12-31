import { readFile, writeFile } from "node:fs/promises";
import type { SupabaseClient } from "@supabase/supabase-js";
import { newsToTypeScript, type NewsRow } from "../src/contentConverters.js";
import { briefToEntries, deepDiveSlug, mergeEntries, weeklySlug, weeklySlugPrefix, type NewsEntry } from "../src/newsEntries.js";
import { extractSlugs, findRemovedSlugs } from "../src/publishGuard.js";
import { parseWeeklyBrief } from "../src/weeklyBrief.js";

/**
 * Publishes one weekly draft from GitHub Actions, without the Render backend
 * or its PAT: same conversion and removal check as the admin approve endpoint,
 * but the result is a changed news.ts in the working tree for the workflow to
 * commit. Every check runs before the first write.
 */

const REVIEWER = "automation";
const WEEK_LABEL_RE = /^\d{4}-W\d{2}$/;

export interface PublishOptions {
  draftId: string;
  /** news.ts in a checkout of main; also what the removal check compares against. */
  newsFile: string;
  /** Without it the database is only read. */
  apply: boolean;
  log: (text: string) => void;
  now?: Date;
}

type StoredRow = NewsRow & { status: string };

function check(action: string, error: { code?: string; message: string } | null): void {
  // Not error.details: it can quote the whole row, and Actions logs are public.
  if (error) throw new Error(`${action}失敗${error.code ? `（${error.code}）` : ""}：${error.message}`);
}

async function renderDraft(
  draft: { id: string; week_label: string; content_md: string },
  published: StoredRow[],
  now: Date
): Promise<NewsEntry[]> {
  const brief = parseWeeklyBrief(draft.content_md);
  if (brief?.contentType !== "markdown") throw new Error("草稿不是 Markdown 週報格式，請改由 /admin 審核發布");
  // A retry after midnight must not change the date of what is already saved.
  const saved = published.find((row) => row.news_id === weeklySlug(draft));
  return briefToEntries(draft, brief, saved?.date ?? now.toISOString().slice(0, 10));
}

export async function publishNews(
  supabase: SupabaseClient,
  { draftId, newsFile, apply, log, now = new Date() }: PublishOptions
): Promise<void> {
  const { data: draft, error: draftError } = await supabase
    .from("news_drafts")
    .select("id, week_label, status, content_md")
    .eq("id", draftId)
    .maybeSingle();
  check("讀取草稿", draftError);
  if (!draft) throw new Error(`找不到草稿 ${draftId}`);
  if (draft.status !== "draft" && draft.status !== "published") {
    throw new Error(`草稿狀態是 ${draft.status}，不發布`);
  }
  if (!WEEK_LABEL_RE.test(draft.week_label)) throw new Error(`週次格式不正確：${draft.week_label}`);

  const { data, error: listError } = await supabase
    .from("content_news")
    .select("*")
    .order("created_at", { ascending: false });
  check("讀取 content_news ", listError);
  const stored = (data ?? []) as StoredRow[];
  const published = stored.filter((row) => row.status === "published");

  const ownSlugs = [weeklySlug(draft), deepDiveSlug(draft)];
  const withdrawn = stored.find((row) => ownSlugs.includes(row.news_id) && row.status !== "published");
  if (withdrawn) throw new Error(`${withdrawn.news_id} 在後台的狀態是 ${withdrawn.status}，不重新上線`);

  const prefix = weeklySlugPrefix(draft.week_label);
  const sameWeek = published.find(
    ({ news_id: slug }) => (slug === prefix || slug.startsWith(`${prefix}-`)) && !ownSlugs.includes(slug)
  );
  if (sameWeek) throw new Error(`${draft.week_label} 已有已發布的週報：${sameWeek.news_id}`);

  // A published draft means an earlier run saved everything but its PR never
  // landed: rebuild the file from the database, which may hold later edits.
  const done = draft.status === "published";
  if (done && !published.some((row) => row.news_id === ownSlugs[0])) {
    throw new Error(`草稿已標記為已發布，但 content_news 沒有 ${ownSlugs[0]}`);
  }
  const entries = done ? [] : await renderDraft(draft, published, now);
  const generated = newsToTypeScript(mergeEntries(published, entries));

  const current = await readFile(newsFile, "utf8");
  const removed = findRemovedSlugs(current, generated);
  if (removed.length > 0) {
    throw new Error(`發布後會從網站移除 ${removed.length} 筆現有內容，未寫入任何資料：\n${removed.map((slug) => `  - ${slug}`).join("\n")}`);
  }

  const before = new Set(extractSlugs(current));
  const added = extractSlugs(generated).filter((slug) => !before.has(slug));
  log(`${draft.week_label}：news.ts 新增 ${added.length} 筆`);
  for (const slug of added) log(`  + ${slug}${ownSlugs.includes(slug) ? "" : "（資料庫已發布、網站上還沒有，會一起上線）"}`);

  if (apply && !done) {
    // One at a time, weekly first: created_at decides the order in the file.
    // Upsert so that a retry overwrites what a failed run left behind.
    for (const entry of entries) {
      const { error } = await supabase.from("content_news").upsert(entry, { onConflict: "news_id" });
      check(`寫入 ${entry.news_id} `, error);
    }
    const timestamp = now.toISOString();
    const { data: updated, error } = await supabase
      .from("news_drafts")
      .update({ status: "published", reviewed_by: REVIEWER, reviewed_at: timestamp, published_at: timestamp })
      .eq("id", draft.id)
      .eq("status", "draft")
      .select("id");
    check("更新草稿狀態", error);
    if (!updated?.length) throw new Error("草稿在發布途中被其他人改了狀態，請確認後重新執行");
  }

  await writeFile(newsFile, generated);
  if (done) log("草稿先前已發布，資料庫不需更動；已重新產生 news.ts。");
  else if (apply) log("已寫入 content_news、草稿標記為已發布，並產生 news.ts。");
  else log(`試跑：已產生 news.ts，資料庫未更動（將寫入 ${entries.length} 筆）；加上 --apply 才會寫入。`);
}
