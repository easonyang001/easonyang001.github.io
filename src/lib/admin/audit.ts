import { adminRequest } from "./apiClient.ts";
import type { ContentType } from "./content.ts";
import { CONTENT_TYPES } from "./contentFields.ts";
import { CONTENT_NAV, NEWS_DRAFTS } from "./routes.ts";

/** In the order of the filter. Mirrors AUDIT_ACTIONS in server/src/audit.ts. */
export const ACTION_LABELS = {
  login: "登入",
  create: "新增",
  update: "修改",
  publish: "發布",
  submit: "送出變更",
  archive: "封存",
  delete: "刪除",
  approve: "核准",
  reject: "退回",
  reopen: "重新開啟",
  refresh: "更新發布狀態",
};
export type AuditAction = keyof typeof ACTION_LABELS;

export const ENTITY_LABELS: Record<ContentType | "news_draft" | "image", string> = {
  news_draft: NEWS_DRAFTS.label,
  news: "News",
  projects: "Projects",
  people: "People",
  publications: "Publications",
  image: "圖片",
};
export type AuditEntityType = keyof typeof ENTITY_LABELS;

export type AuditResult = "success" | "failure";

export interface AuditEntry {
  id: string;
  at: string;
  /** Null for a failed sign-in. */
  actor: string | null;
  // Wider than the types above: the backend may know values this page does not yet.
  action: string;
  entityType: string | null;
  /** A row id, or the storage path of an image. */
  entityId: string | null;
  result: AuditResult;
  metadata: {
    /** HTTP status of the response. */
    status: number;
    slug?: string;
    /** Column names of what changed. */
    fields?: string[];
    prNumber?: number;
    outcome?: "in_sync" | "opened" | "updated" | "merged" | "closed";
    confirmedRemovals?: boolean;
  };
}

export interface AuditPage {
  /** Newest first. */
  entries: AuditEntry[];
  page: number;
  hasMore: boolean;
}

export interface AuditQuery {
  page: number;
  action: AuditAction | "";
  type: AuditEntityType | "";
}

export function listAuditEntries(token: string, { page, action, type }: AuditQuery): Promise<AuditPage> {
  const params = new URLSearchParams({ page: String(page) });
  if (action) params.set("action", action);
  if (type) params.set("type", type);
  return adminRequest(`/api/audit?${params}`, { token });
}

const labelOf = (labels: Record<string, string>, key: string) => labels[key] ?? key;

export const actionLabel = (entry: AuditEntry) => labelOf(ACTION_LABELS, entry.action);

/** What the entry is about, and its admin page if it still has one. Null for a sign-in. */
export function auditEntity(entry: AuditEntry): { label: string; to?: string } | null {
  const { action, entityType, entityId, result, metadata } = entry;
  if (!entityType) return null;
  const typeLabel = labelOf(ENTITY_LABELS, entityType);
  if (entityType === "image") return { label: entityId ? `${typeLabel} ${entityId}` : typeLabel };

  const label = metadata.slug ? `${typeLabel}／${metadata.slug}` : typeLabel;
  const list = entityType === "news_draft" ? NEWS_DRAFTS.to : CONTENT_NAV.find(({ to }) => to.endsWith(`/${entityType}`))?.to;
  if (!list || (action === "delete" && result === "success")) return { label };
  // Submitting concerns the whole type, so it has no row.
  if (!entityId) return action === "submit" ? { label, to: list } : { label };
  return { label, to: `${list}/${entityId}` };
}

const DRAFT_FIELDS: Record<string, string> = { title: "標題", content_md: "內文" };
const OUTCOMES = {
  in_sync: "沒有需要送出的變更",
  opened: "開啟新的 PR",
  updated: "更新既有的 PR",
  merged: "已上線",
  closed: "PR 已關閉，回到待審",
};

/** Extra facts about the entry, each a short phrase. */
export function auditNotes({ entityType, result, metadata }: AuditEntry): string[] {
  const notes: string[] = [];
  const { status, fields, outcome, confirmedRemovals } = metadata;
  if (result === "failure" && status) notes.push(`HTTP ${status}`);
  if (fields?.length) {
    const specs = CONTENT_TYPES.find(({ key }) => key === entityType)?.fields;
    const names = fields
      // Stored alongside the image's URL, so it never changes on its own.
      .filter((name) => !specs?.some(({ pathKey }) => pathKey === name))
      .map((name) => specs?.find(({ key }) => key === name)?.label ?? DRAFT_FIELDS[name] ?? name);
    if (names.length > 0) notes.push(`變更欄位：${names.join("、")}`);
  }
  if (outcome) notes.push(OUTCOMES[outcome]);
  if (confirmedRemovals) notes.push("已確認移除網站上的項目");
  return notes;
}
