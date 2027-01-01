import { Router } from "express";
import { AUDIT_ACTIONS, auditMetadata, type AuditDetails } from "../audit.js";
import { CONTENT_TYPES } from "../contentDiff.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { supabase } from "../supabase.js";

const PAGE_SIZE = 30;
const ENTITY_TYPES: readonly string[] = [...CONTENT_TYPES, "news_draft", "image"];
const COLUMNS = "id, at, actor, action, entity_type, entity_id, result, metadata";
/** Undefined table, as reported by Postgres and by PostgREST's schema cache. */
const MISSING_TABLE = ["42P01", "PGRST205"];

interface AuditRow {
  id: string;
  at: string;
  actor: string | null;
  action: string;
  entity_type: string | null;
  entity_id: string | null;
  result: string;
  metadata: (AuditDetails & { status?: unknown }) | null;
}

/** Undefined when absent or empty, null when it is not one of the allowed values. */
function readFilter(value: unknown, allowed: readonly string[]): string | null | undefined {
  if (value === undefined || value === "") return undefined;
  return typeof value === "string" && allowed.includes(value) ? value : null;
}

/** Read-only: entries are only ever added, by audited(). */
export const auditRouter = Router();
auditRouter.use(requireAuth);

auditRouter.get("/", async (req, res) => {
  const action = readFilter(req.query.action, AUDIT_ACTIONS);
  const type = readFilter(req.query.type, ENTITY_TYPES);
  const pageText = req.query.page ?? "1";
  if (action === null || type === null || typeof pageText !== "string" || !/^[1-9]\d{0,4}$/.test(pageText)) {
    res.status(400).json({ error: "篩選條件或頁碼無效" });
    return;
  }
  const page = Number(pageText);
  const start = (page - 1) * PAGE_SIZE;

  let query = supabase.from("admin_audit_log").select(COLUMNS);
  if (action) query = query.eq("action", action);
  if (type) query = query.eq("entity_type", type);
  // One row more than the page, to know whether another page follows.
  const { data, error } = await query
    .order("at", { ascending: false })
    .order("id", { ascending: false })
    .range(start, start + PAGE_SIZE)
    .returns<AuditRow[]>();

  if (error || !data) {
    console.error("Audit log read failed:", error);
    if (error && MISSING_TABLE.includes(error.code)) {
      // Migration 014 is applied by hand, so this can be deployed before it.
      res.status(503).json({ error: "活動紀錄尚未啟用，請先完成資料庫設定（見 docs/architecture/admin.md 的「稽核紀錄」）" });
      return;
    }
    res.status(502).json({ error: "無法載入活動紀錄，請稍後再試" });
    return;
  }

  res.json({
    entries: data.slice(0, PAGE_SIZE).map((row) => ({
      id: row.id,
      at: row.at,
      actor: row.actor,
      action: row.action,
      entityType: row.entity_type,
      entityId: row.entity_id,
      result: row.result,
      // The same whitelist as when writing, in case a row was added some other way.
      metadata: auditMetadata(Number(row.metadata?.status) || 0, row.metadata ?? {}),
    })),
    page,
    hasMore: data.length > PAGE_SIZE,
  });
});
