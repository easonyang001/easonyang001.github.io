import { adminRequest } from "./apiClient.ts";
import type { ContentType } from "./content.ts";

const REPO_URL = "https://github.com/easonyang001/easonyang001.github.io";
export const PULLS_URL = `${REPO_URL}/pulls`;
export const pullUrl = (number: number) => `${REPO_URL}/pull/${number}`;
export const ACTIONS_URL = `${REPO_URL}/actions`;
export const DEPLOY_RUNS_URL = `${ACTIONS_URL}/workflows/deploy.yml`;

export interface OpenPull {
  number: number;
  title: string;
  url: string;
  /** Missing from a backend deployed before this field was added. */
  branch?: string;
  createdAt: string;
}

export type PullStatus = "auto_merge" | "manual_merge" | "overdue";

export function listOpenPulls(token: string): Promise<OpenPull[]> {
  return adminRequest("/api/github/pulls", { token });
}

export interface ContentSync {
  type: ContentType;
  /** `pr_open` wins over `pending_changes`: the differences may already be in that PR. */
  state: "in_sync" | "pending_changes" | "pr_open";
  /** Slugs the next publish would add to, change on or remove from the site, compared with main. */
  added: string[];
  changed: string[];
  removed: string[];
  /** added + changed + removed. */
  pendingCount: number;
  /** Open PRs for this type, newest first. */
  pulls: OpenPull[];
}

/** One entry per content type. A merge can take a minute to show: the backend caches main. */
export function getContentSync(token: string): Promise<ContentSync[]> {
  return adminRequest("/api/content/sync", { token });
}

export type SubmitResult =
  | { result: "in_sync" }
  | { result: "opened" | "updated"; prUrl: string; prNumber: number };

/**
 * Sends everything that differs from main as one PR. Fails with a 409 listing
 * the slugs in `details` when that removes live entries and it is not confirmed.
 */
export function submitChanges(token: string, type: ContentType, confirmRemovals: boolean): Promise<SubmitResult> {
  return adminRequest(`/api/content/${type}/submit`, { method: "POST", token, json: { confirmRemovals } });
}

// Which branches merge themselves is decided by the workflows; see
// docs/architecture/news-automation.md. The first match wins.
const KINDS: { pattern: RegExp; label: string; autoMerge: boolean }[] = [
  { pattern: /^content\/news-\d+$/, label: "後台 News", autoMerge: true },
  { pattern: /^news\/publish-/, label: "每週 News", autoMerge: true },
  { pattern: /^digest\//, label: "arXiv Digest", autoMerge: true },
  { pattern: /^content\/projects-\d+$/, label: "Projects", autoMerge: false },
  { pattern: /^content\/people-\d+$/, label: "People", autoMerge: false },
  { pattern: /^content\/publications-\d+$/, label: "Publications", autoMerge: false },
];

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

// Checks and merge together may run for at most 40 minutes (the workflows' timeouts).
const OVERDUE_AFTER = HOUR;

/** The backend does not report check results, so a PR that should be gone by now is judged by its age. */
export function describePull({ branch = "", createdAt }: OpenPull, now: number): { kind: string; status: PullStatus } {
  const kind = KINDS.find(({ pattern }) => pattern.test(branch));
  if (!kind?.autoMerge) return { kind: kind?.label ?? "其他", status: "manual_merge" };
  const overdue = now - Date.parse(createdAt) > OVERDUE_AFTER;
  return { kind: kind.label, status: overdue ? "overdue" : "auto_merge" };
}

export function formatAge(createdAt: string, now: number): string {
  const age = now - Date.parse(createdAt);
  if (age < MINUTE) return "剛剛";
  if (age < HOUR) return `${Math.floor(age / MINUTE)} 分鐘前`;
  if (age < DAY) return `${Math.floor(age / HOUR)} 小時前`;
  return `${Math.floor(age / DAY)} 天前`;
}
