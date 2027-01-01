import { Router } from "express";
import { marked } from "marked";
import { audited, changedFields } from "../audit.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { supabase } from "../supabase.js";
import { getFile, publishFileChange } from "../github.js";
import { findRemovedSlugs } from "../publishGuard.js";
import { sanitizeRichText } from "../sanitize.js";
import { newsToTypeScript, type NewsRow } from "../contentConverters.js";
import { briefToEntries, mergeEntries, newsEntry, weeklySlug, type NewsEntry } from "../newsEntries.js";
import { summarizeQaReport } from "../newsQaStatus.js";
import { parseWeeklyBrief } from "../weeklyBrief.js";

const NEWS_FILE_PATH = "src/data/news.ts";
const DRAFT_LIST_COLUMNS = "id, week_label, title, status, created_at, reviewed_at, published_at, qa_report";
/** Postgres' undefined_column. */
const UNDEFINED_COLUMN = "42703";
const SUMMARY_MAX_CHARS = 500;
const TITLE_MAX_CHARS = 200;

function isNonEmptyString(v: unknown, max?: number): v is string {
  return typeof v === "string" && v.trim().length > 0 && (max === undefined || v.length <= max);
}

/** First non-empty paragraph after the leading heading, stripped of markdown syntax. */
function extractSummary(markdown: string, fallback: string): string {
  const paragraphs = markdown
    .split(/\n\s*\n/)
    .map((p) => p.replace(/^#+\s*/, "").replace(/[*_`#]/g, "").trim())
    .filter((p) => p.length > 0 && !p.startsWith("["));

  const summary = paragraphs[0] || fallback;
  return summary.length > SUMMARY_MAX_CHARS ? `${summary.slice(0, SUMMARY_MAX_CHARS - 1)}…` : summary;
}

export const newsAutomationRouter = Router();
newsAutomationRouter.use(requireAuth);

newsAutomationRouter.get("/drafts", async (_req, res) => {
  const list = (columns: string) =>
    supabase
      .from("news_drafts")
      .select(columns)
      .order("created_at", { ascending: false })
      .returns<Record<string, unknown>[]>();

  let { data, error } = await list(`${DRAFT_LIST_COLUMNS}, pr_number, pr_url`);
  if (error?.code === UNDEFINED_COLUMN) {
    // Migration 013 is applied by hand, so this can be deployed before it.
    ({ data, error } = await list(DRAFT_LIST_COLUMNS));
  }

  if (error || !data) {
    console.error("News drafts list failed:", error);
    res.status(502).json({ error: "Failed to load news drafts" });
    return;
  }
  res.json(
    data.map(({ qa_report, ...draft }) => ({
      pr_number: null,
      pr_url: null,
      ...draft,
      qa_status: summarizeQaReport(qa_report),
    }))
  );
});

newsAutomationRouter.get("/drafts/:id", async (req, res) => {
  const { data, error } = await supabase.from("news_drafts").select("*").eq("id", req.params.id).maybeSingle();

  if (error) {
    console.error("News draft read failed:", error);
    res.status(502).json({ error: "Failed to load news draft" });
    return;
  }
  if (!data) {
    res.status(404).json({ error: "Not found" });
    return;
  }

  let paperIntelligence = null;
  if (data.deep_dive_arxiv_id) {
    const { data: intelligence, error: intelligenceError } = await supabase
      .from("paper_intelligence")
      .select("*")
      .eq("arxiv_id", data.deep_dive_arxiv_id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (intelligenceError) {
      // Evidence panel is a review aid, not a publish gate -- log and
      // still return the draft rather than failing the whole request.
      console.error("Paper intelligence read failed:", intelligenceError);
    } else {
      paperIntelligence = intelligence;
    }
  }

  res.json({ ...data, paper_intelligence: paperIntelligence });
});

newsAutomationRouter.patch("/drafts/:id", audited("update", "news_draft", async (req, res, audit) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const updates: Record<string, unknown> = {};

  if (body.title !== undefined) {
    if (!isNonEmptyString(body.title, TITLE_MAX_CHARS)) {
      res.status(400).json({ error: `title must be 1-${TITLE_MAX_CHARS} characters` });
      return;
    }
    updates.title = body.title;
  }
  if (body.content_md !== undefined) {
    if (!isNonEmptyString(body.content_md)) {
      res.status(400).json({ error: "content_md must be a non-empty string" });
      return;
    }
    updates.content_md = body.content_md;
  }
  if (Object.keys(updates).length === 0) {
    res.status(400).json({ error: "Nothing to update" });
    return;
  }

  const { data: existing, error: readError } = await supabase
    .from("news_drafts")
    .select("status, title, content_md")
    .eq("id", req.params.id)
    .maybeSingle();

  if (readError) {
    console.error("News draft read failed:", readError);
    res.status(502).json({ error: "Failed to load news draft" });
    return;
  }
  if (!existing) {
    res.status(404).json({ error: "Not found" });
    return;
  }
  if (existing.status !== "draft") {
    res.status(403).json({ error: "Only drafts can be edited" });
    return;
  }

  const { data, error } = await supabase
    .from("news_drafts")
    .update(updates)
    .eq("id", req.params.id)
    .select()
    .maybeSingle();

  if (error) {
    console.error("News draft update failed:", error);
    res.status(502).json({ error: "Failed to update news draft" });
    return;
  }
  audit.fields = changedFields(existing, updates, Object.keys(updates));
  res.json(data);
}));

newsAutomationRouter.patch("/drafts/:id/reject", audited("reject", "news_draft", async (req, res) => {
  const { data, error } = await supabase
    .from("news_drafts")
    .update({ status: "rejected", reviewed_by: req.user?.username, reviewed_at: new Date().toISOString() })
    .eq("id", req.params.id)
    .eq("status", "draft")
    .select()
    .maybeSingle();

  if (error) {
    console.error("News draft reject failed:", error);
    res.status(502).json({ error: "Failed to reject news draft" });
    return;
  }
  if (!data) {
    res.status(404).json({ error: "Not found, or not in draft status" });
    return;
  }
  res.json(data);
}));

newsAutomationRouter.patch("/drafts/:id/approve", audited("approve", "news_draft", async (req, res, audit) => {
  const { data: draft, error: readError } = await supabase
    .from("news_drafts")
    .select("*")
    .eq("id", req.params.id)
    .maybeSingle();

  if (readError) {
    console.error("News draft read failed:", readError);
    res.status(502).json({ error: "Failed to load news draft" });
    return;
  }
  if (!draft) {
    res.status(404).json({ error: "Not found" });
    return;
  }
  if (draft.status !== "draft") {
    res.status(409).json({ error: "This draft has already been reviewed" });
    return;
  }

  const today = new Date().toISOString().slice(0, 10);
  let entries: NewsEntry[];
  try {
    const brief = parseWeeklyBrief(draft.content_md);
    entries = brief
      ? await briefToEntries(draft, brief, today)
      : [
          newsEntry(weeklySlug(draft), today, {
            title: draft.title,
            summary: extractSummary(draft.content_md, draft.title),
            content: sanitizeRichText(await marked.parse(draft.content_md)),
          }),
        ];
  } catch (error) {
    res.status(400).json({ error: error instanceof Error ? error.message : "Invalid weekly brief" });
    return;
  }

  const { data: published, error: listError } = await supabase
    .from("content_news")
    .select("*")
    .eq("status", "published")
    .order("created_at", { ascending: false });

  if (listError || !published) {
    console.error("News draft approve (load) failed:", listError);
    res.status(502).json({ error: "Failed to load published content" });
    return;
  }

  const fileContent = newsToTypeScript(mergeEntries(published as NewsRow[], entries));

  // Nothing has been written yet, so a refusal here leaves the draft as it was.
  let removedSlugs: string[];
  try {
    const current = await getFile(NEWS_FILE_PATH);
    removedSlugs = findRemovedSlugs(current.content, fileContent);
  } catch (err) {
    console.error("News draft approve (removal check) failed:", err);
    res.status(502).json({ error: "無法檢查網站上的現有內容，尚未核准。請稍後再試。" });
    return;
  }
  if (removedSlugs.length > 0) {
    res.status(409).json({
      error: `核准後會從網站移除 ${removedSlugs.length} 筆現有內容，尚未核准`,
      details: removedSlugs,
    });
    return;
  }

  for (const entry of entries) {
    // Upsert on news_id rather than insert: if a prior approve attempt got
    // this far but then failed before opening the GitHub PR, the row is
    // left behind with nothing actually published. A plain insert would
    // hit the unique constraint on news_id and permanently block retrying
    // this week's draft, so upsert lets a retry overwrite it and continue.
    const { error: insertError } = await supabase.from("content_news").upsert(entry, { onConflict: "news_id" });

    if (insertError) {
      console.error("News draft approve (content_news upsert) failed:", insertError);
      res.status(502).json({ error: "Failed to save the News entry" });
      return;
    }
  }

  try {
    const result = await publishFileChange(
      "content/news",
      NEWS_FILE_PATH,
      fileContent,
      "content: update news",
      "content: update news",
      "Published via News Drafts (weekly automation). Review before merging — this never writes to main directly."
    );

    audit.prNumber = result.prNumber;

    await supabase
      .from("news_drafts")
      .update({
        status: "published",
        reviewed_by: req.user?.username,
        reviewed_at: new Date().toISOString(),
        published_at: new Date().toISOString(),
      })
      .eq("id", req.params.id);

    // On its own, so that a missing column (migration 013) cannot undo the update above.
    const { error: prError } = await supabase
      .from("news_drafts")
      .update({ pr_number: result.prNumber, pr_url: result.prUrl })
      .eq("id", req.params.id);
    if (prError) console.error("News draft approve (saving the pull request) failed:", prError);

    res.json({ prUrl: result.prUrl });
  } catch (err) {
    // The content_news row already exists and is marked published -- retry
    // from Content -> News (its Publish button re-runs the same regenerate
    // + PR step) rather than through this endpoint again.
    console.error("News draft approve (GitHub PR) failed:", err);
    res.status(502).json({
      error: "News entry created, but failed to open the pull request. Retry publishing it from Content -> News.",
    });
  }
}));
