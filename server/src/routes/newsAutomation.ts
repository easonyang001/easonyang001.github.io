import { Router } from "express";
import { audited, changedFields } from "../audit.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { publishLimiter } from "./publishLimiter.js";
import { supabase } from "../supabase.js";
import { getFile, getPullState, publishFileChange, type PullState } from "../github.js";
import { extractSlugs, findRemovedSlugs } from "../publishGuard.js";
import { newsToTypeScript, type NewsRow } from "../contentConverters.js";
import { deepDiveSlug, draftToEntries, mergeEntries, weeklySlug, type DraftRef, type NewsEntry } from "../newsEntries.js";
import { summarizeQaReport } from "../newsQaStatus.js";

const NEWS_FILE_PATH = "src/data/news.ts";
const DRAFT_LIST_COLUMNS = "id, week_label, title, status, created_at, reviewed_at, published_at, qa_report";
/** Postgres' undefined_column. */
const UNDEFINED_COLUMN = "42703";
/** PostgREST's answer when an update names a column the table lacks. */
const UNKNOWN_COLUMN = "PGRST204";
const TITLE_MAX_CHARS = 200;

function isNonEmptyString(v: unknown, max?: number): v is string {
  return typeof v === "string" && v.trim().length > 0 && (max === undefined || v.length <= max);
}

interface PublishedDraft extends DraftRef {
  status: string;
  reviewed_by: string | null;
  reviewed_at: string | null;
  published_at: string | null;
  // Missing before migration 013.
  pr_number?: number | null;
  pr_url?: string | null;
}

async function readDraft(id: string): Promise<PublishedDraft | null> {
  const { data, error } = await supabase.from("news_drafts").select("*").eq("id", id).maybeSingle<PublishedDraft>();
  if (error) throw error;
  return data;
}

/**
 * Moves an approved draft on once its pull request has ended. Every update is
 * conditional, so two tabs asking at once do no harm.
 */
async function settleDraft(draft: PublishedDraft, prNumber: number, pull: PullState): Promise<"merged" | "closed"> {
  // Two News PRs can carry the same entries. When the newer one is merged, the
  // workflow closes the older: unmerged, but its content is live.
  const live =
    pull.state === "merged" || extractSlugs((await getFile(NEWS_FILE_PATH)).content).includes(weeklySlug(draft));

  if (!live) {
    // Approving stored these as published. Left so, the next News publish would put them on the site.
    const { error } = await supabase
      .from("content_news")
      .update({ status: "draft" })
      .in("news_id", [weeklySlug(draft), deepDiveSlug(draft)])
      .eq("status", "published");
    if (error) throw error;
  }

  // The pull request stays on a returned draft: it is how the admin pages know why it came back.
  const { error } = await supabase
    .from("news_drafts")
    .update(
      live
        ? { status: "published", published_at: pull.endedAt ?? new Date().toISOString() }
        : { status: "draft", reviewed_by: null, reviewed_at: null }
    )
    .eq("id", draft.id)
    .eq("status", "approved")
    .eq("pr_number", prNumber);
  if (error) throw error;
  return live ? "merged" : "closed";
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

// What approving would publish, for the text in the request. Stores nothing.
newsAutomationRouter.post("/drafts/:id/preview", async (req, res) => {
  const { title, content_md } = (req.body ?? {}) as Record<string, unknown>;
  if (!isNonEmptyString(title, TITLE_MAX_CHARS)) {
    res.status(400).json({ error: `title must be 1-${TITLE_MAX_CHARS} characters` });
    return;
  }
  if (!isNonEmptyString(content_md)) {
    res.status(400).json({ error: "content_md must be a non-empty string" });
    return;
  }

  const { data: draft, error: readError } = await supabase
    .from("news_drafts")
    .select("id, week_label")
    .eq("id", req.params.id)
    .maybeSingle<DraftRef>();

  if (readError) {
    console.error("News draft read failed:", readError);
    res.status(502).json({ error: "Failed to load news draft" });
    return;
  }
  if (!draft) {
    res.status(404).json({ error: "Not found" });
    return;
  }

  try {
    const today = new Date().toISOString().slice(0, 10);
    const entries = await draftToEntries({ ...draft, title, content_md }, today);
    res.json({ entries: entries.map((entry) => ({ title: entry.title, summary: entry.summary, content: entry.content })) });
  } catch (error) {
    res.status(400).json({ error: error instanceof Error ? error.message : "Invalid weekly brief" });
  }
});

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

newsAutomationRouter.patch("/drafts/:id/reopen", audited("reopen", "news_draft", async (req, res) => {
  const { data, error } = await supabase
    .from("news_drafts")
    .update({ status: "draft", reviewed_by: null, reviewed_at: null })
    .eq("id", req.params.id)
    .eq("status", "rejected")
    .select()
    .maybeSingle();

  if (error) {
    console.error("News draft reopen failed:", error);
    res.status(502).json({ error: "Failed to reopen news draft" });
    return;
  }
  if (!data) {
    res.status(404).json({ error: "Not found, or not rejected" });
    return;
  }
  res.json(data);
}));

// A GET that may update the draft: it only records what already happened on GitHub.
newsAutomationRouter.get("/drafts/:id/status", audited("refresh", "news_draft", async (req, res, audit) => {
  audit.skip = true;
  try {
    let draft = await readDraft(req.params.id);
    if (!draft) {
      res.status(404).json({ error: "Not found" });
      return;
    }

    let prState: PullState["state"] | null = null;
    if (draft.status === "approved" && draft.pr_number) {
      const prNumber = draft.pr_number;
      const pull = await getPullState(prNumber);
      prState = pull.state;
      if (pull.state !== "open") {
        audit.outcome = await settleDraft(draft, prNumber, pull);
        audit.prNumber = prNumber;
        audit.skip = false;
        draft = (await readDraft(req.params.id)) ?? draft;
      }
    }

    const { status, reviewed_by, reviewed_at, published_at, pr_number = null, pr_url = null } = draft;
    res.json({ status, reviewed_by, reviewed_at, published_at, pr_number, pr_url, pr_state: prState });
  } catch (err) {
    console.error("News draft status check failed:", err);
    res.status(502).json({ error: "無法檢查發布狀態，請稍後再試。" });
  }
}));

newsAutomationRouter.patch("/drafts/:id/approve", publishLimiter, audited("approve", "news_draft", async (req, res, audit) => {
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
    entries = await draftToEntries(draft, today);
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

    const review = { reviewed_by: req.user?.username, reviewed_at: new Date().toISOString() };
    const save = (updates: Record<string, unknown>) =>
      supabase.from("news_drafts").update({ ...review, ...updates }).eq("id", req.params.id);

    let { error } = await save({ status: "approved", pr_number: result.prNumber, pr_url: result.prUrl });
    if (error?.code === UNKNOWN_COLUMN || error?.code === UNDEFINED_COLUMN) {
      // Before migration 013 the pull request can't be stored, so nothing could ever
      // move the draft on from "approved".
      ({ error } = await save({ status: "published", published_at: review.reviewed_at }));
    }
    // The pull request is open either way, and a failure here would invite a second one.
    if (error) console.error("News draft approve (saving the status) failed:", error);

    res.json({ prUrl: result.prUrl, prNumber: result.prNumber });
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
