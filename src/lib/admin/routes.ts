import { CONTENT_TYPES } from "./contentFields.ts";

export interface AdminNavItem {
  to: string;
  label: string;
}

export const OVERVIEW: AdminNavItem = { to: "/admin", label: "總覽" };
export const NEWS_DRAFTS: AdminNavItem = { to: "/admin/news-drafts", label: "新聞草稿" };
export const PUBLISHING: AdminNavItem = { to: "/admin/publishing", label: "發布狀態" };
export const ACTIVITY: AdminNavItem = { to: "/admin/activity", label: "活動紀錄" };
export const CONTENT_NAV: AdminNavItem[] = CONTENT_TYPES.map(({ key, label }) => ({
  to: `/admin/content/${key}`,
  label,
}));

const SECTIONS = [{ to: "/admin/login", label: "登入" }, NEWS_DRAFTS, ...CONTENT_NAV, PUBLISHING, ACTIVITY];

/** The document title for an admin URL. Always starts with 後台. */
export function adminPageTitle(pathname: string): string {
  const path = pathname.replace(/\/+$/, "");
  if (path === OVERVIEW.to) return `後台 — ${OVERVIEW.label}`;
  const section = SECTIONS.find(({ to }) => path === to || path.startsWith(`${to}/`));
  if (!section) return "後台";
  if (path === section.to) return `後台 — ${section.label}`;
  const action = section === NEWS_DRAFTS ? "審核" : path.endsWith("/new") ? "新增" : "編輯";
  return `後台 — ${action} ${section.label}`;
}
