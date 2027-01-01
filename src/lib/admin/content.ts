import { adminRequest } from "./apiClient.ts";

export type ContentType = "news" | "projects" | "people" | "publications";
export type DraftStatus = "draft" | "published" | "archived";

export interface DraftSummary {
  id: string;
  status: DraftStatus;
  created_at: string;
  updated_at: string;
  [idColumn: string]: unknown;
}

export type DraftRecord = Record<string, unknown> & { id: string; status: DraftStatus };

export function listDrafts(token: string, type: ContentType): Promise<DraftSummary[]> {
  return adminRequest(`/api/content/${type}/drafts`, { token });
}

export function getDraft(token: string, type: ContentType, id: string): Promise<DraftRecord> {
  return adminRequest(`/api/content/${type}/drafts/${id}`, { token });
}

export function createDraft(
  token: string,
  type: ContentType,
  body: Record<string, unknown>
): Promise<DraftRecord> {
  return adminRequest(`/api/content/${type}/drafts`, { method: "POST", token, json: body });
}

export function updateDraft(
  token: string,
  type: ContentType,
  id: string,
  body: Record<string, unknown>
): Promise<DraftRecord> {
  return adminRequest(`/api/content/${type}/drafts/${id}`, { method: "PUT", token, json: body });
}

export function publishDraft(token: string, type: ContentType, id: string): Promise<{ prUrl: string }> {
  return adminRequest(`/api/content/${type}/drafts/${id}/publish`, { method: "PATCH", token });
}

export function archiveDraft(token: string, type: ContentType, id: string): Promise<DraftRecord> {
  return adminRequest(`/api/content/${type}/drafts/${id}/archive`, { method: "PATCH", token });
}

export function deleteDraft(token: string, type: ContentType, id: string): Promise<void> {
  return adminRequest(`/api/content/${type}/drafts/${id}`, { method: "DELETE", token });
}
