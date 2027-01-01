import { Router } from "express";
import { CONTENT_TYPES, diffContent, type ContentItem, type ContentType, type DbRow } from "../contentDiff.js";
import { getFile, listOpenPulls, type OpenPull } from "../github.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { parseEntries } from "../publishGuard.js";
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

function isPullFor(type: ContentType, branch: string): boolean {
  // The weekly workflow opens its News PRs from news/*.
  return new RegExp(`^content/${type}-\\d+$`).test(branch) || (type === "news" && branch.startsWith("news/"));
}

async function readSync(type: ContentType, openPulls: OpenPull[]): Promise<ContentSync> {
  const [items, rows] = await Promise.all([readMain(type), readRows(type)]);
  const diff = diffContent(type, items, rows);
  const isPublished = (row: { dbStatus: string }) => row.dbStatus === "published";

  const added = diff.onlyInDb.filter(isPublished).map((row) => row.slug);
  const changed = diff.different.filter(isPublished).map((row) => row.slug);
  const removed = [...diff.onlyInRepo, ...diff.different.filter((row) => !isPublished(row)).map((row) => row.slug)];
  const pendingCount = added.length + changed.length + removed.length;
  const pulls = openPulls.filter((pull) => isPullFor(type, pull.branch));
  const state = pulls.length > 0 ? "pr_open" : pendingCount > 0 ? "pending_changes" : "in_sync";
  return { type, state, added, changed, removed, pendingCount, pulls };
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
