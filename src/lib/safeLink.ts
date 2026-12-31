/**
 * Returns the href if it is safe to render as a public link, otherwise null.
 * Accepted: absolute https:// URLs and site-internal paths ("/foo", not "//host").
 * Rejected: null/empty, placeholder strings like "None", file://, http://,
 * javascript:, relative paths, and anything else.
 */
export function safeLinkHref(value: string | null | undefined): string | null {
  if (typeof value !== "string") return null;
  const v = value.trim();
  if (!v) return null;
  if (v.startsWith("/") && !v.startsWith("//") && !v.includes("\\")) return v;
  try {
    const url = new URL(v);
    return url.protocol === "https:" && url.hostname ? v : null;
  } catch {
    return null;
  }
}
