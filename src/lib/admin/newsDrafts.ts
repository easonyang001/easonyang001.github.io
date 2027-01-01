import { adminRequest } from "./apiClient.ts";

export type NewsDraftStatus = "draft" | "approved" | "published" | "rejected";

/** All languages' QA reports as one result. "none": the draft has no report. */
export type QaStatus = QaReport["status"] | "none";

export interface NewsDraftSummary {
  id: string;
  week_label: string;
  title: string;
  status: NewsDraftStatus;
  created_at: string;
  reviewed_at: string | null;
  published_at: string | null;
}

export interface NewsDraftPull {
  /** The pull request that approving the draft opened, if known. Kept when it was closed unmerged. */
  pr_number: number | null;
  pr_url: string | null;
}

export interface NewsDraftListItem extends NewsDraftSummary, NewsDraftPull {
  qa_status: QaStatus;
}

/** The fields of a draft that checking its pull request can change. */
export type PublishStatus = Pick<NewsDraftRecord, "status" | "reviewed_by" | "reviewed_at" | "published_at"> &
  NewsDraftPull;

export interface NewsDraftSource {
  type: "arxiv" | "news";
  id: string;
  title: string;
  url: string;
  relevanceScore: number;
}

export interface QaReport {
  status: "pass" | "needs_review";
  score: number;
  unsupported_claims: string[];
  numerical_mismatches: string[];
  missing_caveats: string[];
  overclaiming: string[];
  other_issues: string[];
  summary: string;
}

/** The languages of a weekly brief, in the order they are shown. */
export const DRAFT_LANGUAGES = [
  { key: "zh-TW", label: "中文" },
  { key: "en", label: "English" },
  { key: "fr", label: "Français" },
] as const;

/** One language's result, read as the server and publish_gate.py do: an unsupported claim is never a pass. */
export function languageQaStatus(report: QaReport | undefined): QaStatus {
  if (!report) return "none";
  return report.unsupported_claims.length > 0 ? "needs_review" : report.status;
}

export interface PaperIntelligenceEvidence {
  claim: string;
  evidence: string;
  strength: "strong" | "moderate" | "weak" | "unsupported";
}

export interface PaperIntelligence {
  research_question: string;
  motivation: string;
  research_gap: string;
  core_contribution: string;
  method: {
    core_idea: string;
    quantum_component: string;
    classical_component: string;
  };
  experiments: {
    datasets: string[];
    baselines: string[];
    metrics: string[];
    hardware_or_simulator: string;
  };
  key_results: string[];
  author_claims: string[];
  limitations: string[];
  unsupported_or_weak_claims: string[];
  evidence: PaperIntelligenceEvidence[];
}

// Without the pull request before migration 013.
export interface NewsDraftRecord extends NewsDraftSummary, Partial<NewsDraftPull> {
  content_md: string;
  sources: NewsDraftSource[];
  model: string;
  prompt_hash: string;
  reviewed_by: string | null;
  // Optional: predates this field (see supabase/migrations/010_qa_report.sql),
  // and even a fresh draft can be missing a language if that language's
  // critic call failed. Review aid only, never part of published output.
  qa_report: Partial<Record<"zh-TW" | "en" | "fr", QaReport>> | null;
  // Optional: predates this field (see
  // supabase/migrations/011_deep_dive_arxiv_id.sql), and null whenever
  // there was no deep-dive candidate that week or its analysis failed.
  deep_dive_arxiv_id: string | null;
  // Looked up server-side from deep_dive_arxiv_id -- see
  // server/src/routes/newsAutomation.ts's GET /drafts/:id. Null whenever
  // deep_dive_arxiv_id is null, or no matching row exists yet.
  paper_intelligence: PaperIntelligence | null;
}

export function listNewsDrafts(token: string): Promise<NewsDraftListItem[]> {
  return adminRequest("/api/news/drafts", { token });
}

export function getNewsDraft(token: string, id: string): Promise<NewsDraftRecord> {
  return adminRequest(`/api/news/drafts/${id}`, { token });
}

export function updateNewsDraft(
  token: string,
  id: string,
  body: { title?: string; content_md?: string }
): Promise<NewsDraftRecord> {
  return adminRequest(`/api/news/drafts/${id}`, { method: "PATCH", token, json: body });
}

/** An entry as approving would publish it. A weekly brief's `content` is the JSON
 * parseWeeklyBrief reads, its deep dive's the JSON parseDeepDive reads. */
export interface PreviewEntry {
  title: string;
  summary: string;
  content: string;
}

/** Renders the given text, stored or not, the way the backend publishes it. */
export function previewNewsDraft(
  token: string,
  id: string,
  body: { title: string; content_md: string }
): Promise<{ entries: PreviewEntry[] }> {
  return adminRequest(`/api/news/drafts/${id}/preview`, { method: "POST", token, json: body });
}

export function approveNewsDraft(token: string, id: string): Promise<{ prUrl: string }> {
  return adminRequest(`/api/news/drafts/${id}/approve`, { method: "PATCH", token });
}

/** Asks GitHub about the draft's pull request, and moves the draft on when it was merged or closed. */
export function checkPublishStatus(token: string, id: string): Promise<PublishStatus> {
  return adminRequest(`/api/news/drafts/${id}/status`, { token });
}

export function reopenNewsDraft(token: string, id: string): Promise<NewsDraftRecord> {
  return adminRequest(`/api/news/drafts/${id}/reopen`, { method: "PATCH", token });
}

export function rejectNewsDraft(token: string, id: string): Promise<NewsDraftRecord> {
  return adminRequest(`/api/news/drafts/${id}/reject`, { method: "PATCH", token });
}
