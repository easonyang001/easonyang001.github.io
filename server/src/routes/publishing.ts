import { Router, type Request } from "express";
import { audited } from "../audit.js";
import { CONTENT_TYPES, diffContent, type ContentItem, type ContentType, type DbRow } from "../contentDiff.js";
import { getFile, listOpenPulls, publishFileChange, updatePullFile, type OpenPull } from "../github.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { findRemovedSlugs, parseEntries } from "../publishGuard.js";
import { publishLimiter } from "./publishLimiter.js";
import { supabase } from "../supabase.js";
import { SPECS } from "./content.js";

export interface ContentSync {
  type: ContentType;
  state: "in_sync" | "pending_changes" | "pr_open";
  /** Slugs the next publish would add to, change on or remove from the site, compared with main. */
  added: string[];
  changed: string[];
  removed: string[];
  pendingCount: number;
  /** Open PRs for this type, newest first (GitHub's order). */
  pulls: OpenPull[];
}

const MAIN_CACHE_MS = 60_000;
const mainCache = new Map<ContentType, { expires: number; items: Promise<ContentItem[]> }>();

/** Only for display: the removal check before publishing must keep reading main directly. */
function readMain(type: ContentType): Promise<ContentItem[]> {
  const cached = mainCache.get(type);
  if (cached && cached.expires > Date.now()) return cached.items;
  const items = getFile(SPECS[type].filePath).then((file) => parseEntries(file.content));
  mainCache.set(type, { expires: Date.now() + MAIN_CACHE_MS, items });
  // A failure is reported by whoever awaits it, and must not be served again.
  items.catch(() => mainCache.delete(type));
  return items;
}

async function readRows(type: ContentType): Promise<DbRow[]> {
  const { data, error } = await supabase
    .from(SPECS[type].table)
    .select("*")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data;
}

/** PRs this backend opened, whose branch it may therefore write to. */
function isAdminPull(type: ContentType, branch: string): boolean {
  return new RegExp(`^content/${type}-\\d+$`).test(branch);
}

function isPullFor(type: ContentType, branch: string): boolean {
  // The weekly workflow opens its News PRs from news/*.
  return isAdminPull(type, branch) || (type === "news" && branch.startsWith("news/"));
}

function pendingChanges(type: ContentType, items: ContentItem[], rows: DbRow[]) {
  const diff = diffContent(type, items, rows);
  const isPublished = (row: { dbStatus: string }) => row.dbStatus === "published";

  const added = diff.onlyInDb.filter(isPublished).map((row) => row.slug);
  const changed = diff.different.filter(isPublished).map((row) => row.slug);
  const removed = [...diff.onlyInRepo, ...diff.different.filter((row) => !isPublished(row)).map((row) => row.slug)];
  return { added, changed, removed, pendingCount: added.length + changed.length + removed.length };
}

async function readSync(type: ContentType, openPulls: OpenPull[]): Promise<ContentSync> {
  const [items, rows] = await Promise.all([readMain(type), readRows(type)]);
  const pending = pendingChanges(type, items, rows);
  const pulls = openPulls.filter((pull) => isPullFor(type, pull.branch));
  const state = pulls.length > 0 ? "pr_open" : pending.pendingCount > 0 ? "pending_changes" : "in_sync";
  return { type, state, ...pending, pulls };
}

export const publishingRouter = Router();

publishingRouter.get("/sync", requireAuth, async (_req, res) => {
  try {
    const openPulls = await listOpenPulls();
    res.json(await Promise.all(CONTENT_TYPES.map((type) => readSync(type, openPulls))));
  } catch (err) {
    console.error("Content sync check failed:", err);
    res.status(502).json({ error: "無法比對網站與後台的內容，請稍後再試。" });
  }
});

const knownType = (value: string) => CONTENT_TYPES.find((type) => type === value);
const auditedType = (req: Request) => knownType(req.params.type) ?? null;

/** Rebuilds the type's data file from every published row, and opens a PR or updates the one already open. */
publishingRouter.post("/:type/submit", requireAuth, publishLimiter, audited("submit", auditedType, async (req, res, audit) => {
  const type = knownType(req.params.type);
  if (!type) {
    res.status(400).json({ error: "Unknown content type" });
    return;
  }
  const { filePath, toTypeScript } = SPECS[type];
  const confirmRemovals = (req.body as Record<string, unknown> | undefined)?.confirmRemovals === true;
  audit.confirmedRemovals = confirmRemovals;
  // The next sync check should compare with the same main as this does.
  mainCache.delete(type);

  let fileContent: string;
  let removedSlugs: string[];
  try {
    const [main, rows] = await Promise.all([getFile(filePath), readRows(type)]);
    if (pendingChanges(type, parseEntries(main.content), rows).pendingCount === 0) {
      audit.outcome = "in_sync";
      res.json({ result: "in_sync" });
      return;
    }
    fileContent = toTypeScript(rows.filter((row) => row.status === "published"));
    removedSlugs = findRemovedSlugs(main.content, fileContent);
  } catch (err) {
    console.error("Content submit (comparison) failed:", err);
    res.status(502).json({ error: "無法比對網站與後台的內容，尚未送出。請稍後再試。" });
    return;
  }
  if (removedSlugs.length > 0 && !confirmRemovals) {
    res.status(409).json({
      error: `送出後會從網站移除 ${removedSlugs.length} 筆現有內容，尚未送出`,
      details: removedSlugs,
    });
    return;
  }

  const message = `content: update ${type}`;
  try {
    const openPull = (await listOpenPulls()).find((pull) => isAdminPull(type, pull.branch));
    if (openPull) {
      await updatePullFile(openPull.branch, filePath, fileContent, message);
      audit.outcome = "updated";
      audit.prNumber = openPull.number;
      res.json({ result: "updated", prUrl: openPull.url, prNumber: openPull.number });
      return;
    }
    const pr = await publishFileChange(
      `content/${type}`,
      filePath,
      fileContent,
      message,
      message,
      "Submitted via the /admin panel: every published entry of this type. Review before merging — this never writes to main directly."
    );
    audit.outcome = "opened";
    audit.prNumber = pr.prNumber;
    res.json({ result: "opened", prUrl: pr.prUrl, prNumber: pr.prNumber });
  } catch (err) {
    console.error("Content submit (GitHub PR) failed:", err);
    res.status(502).json({ error: "無法開啟或更新 Pull Request，變更尚未送出。請稍後再試。" });
  }
}));
