/**
 * Format rules for content values, shared by the content API, the admin form
 * (src/lib/admin/validation.ts) and the public pages (src/lib/safeLink.ts).
 *
 * It lives here because Render deploys only server/, so the server cannot
 * import from src/. Keep it free of imports: it is also bundled for the browser.
 */

const SLUG_RE = /^[a-z0-9-]+$/;
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const MIN_YEAR = 1900;
export const MAX_YEAR = 2100;

export function isSlug(value: string): boolean {
  return SLUG_RE.test(value);
}

export function isYear(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= MIN_YEAR && value <= MAX_YEAR;
}

/** YYYY-MM-DD, and a day that exists: not 2026-13-45 or 2026-02-30. */
export function isCalendarDate(value: string): boolean {
  const match = DATE_RE.exec(value);
  if (!match) return false;
  const [year, month, day] = match.slice(1).map(Number);
  if (!isYear(year)) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

export function isEmail(value: string): boolean {
  return EMAIL_RE.test(value);
}

/**
 * Returns the href if it is safe to render as a public link, otherwise null.
 * Accepted: absolute https:// URLs and site-internal paths ("/foo", not "//host").
 * Rejected: null/empty, placeholder strings like "None", file://, http://,
 * javascript:, relative paths, and anything else.
 */
export function safeLinkHref(value: string | null | undefined): string | null {
  if (typeof value !== "string") return null;
  const v = value.trim();
  // Browsers drop tabs and newlines inside a URL, so "/<tab>/host" would leave the site.
  if (!v || /[\t\r\n]/.test(v)) return null;
  if (v.startsWith("/") && !v.startsWith("//") && !v.includes("\\")) return v;
  if (!/^https:\/\//i.test(v)) return null;
  try {
    return new URL(v).hostname ? v : null;
  } catch {
    return null;
  }
}

/**
 * Whether a News entry's content is JSON (a weekly brief or a deep dive) and
 * not HTML. Also true for broken JSON, which must not be treated as HTML.
 */
export function isStructuredContent(content: unknown): content is string {
  return typeof content === "string" && content.trimStart().startsWith("{");
}
