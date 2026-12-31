import { toPlainText } from "../plainText.ts";

// Loose text before the first element is an old brief's label, not a paragraph.
const LOOSE_TEXT = /^[^<]+/;
const LEADING_HEADING = /^\s*<h[1-6][^>]*>[\s\S]*?<\/h[1-6]>/i;

/** Letters, digits and symbols only, so markup, spacing and punctuation cannot hide a repeat. */
function normalise(input: string): string {
  return toPlainText(input).normalize("NFKC").toLowerCase().replace(/[\s\p{P}]+/gu, "");
}

/**
 * True when the article body opens with the text of its lead, with or without
 * the body's first heading. The lead may span several blocks of the body
 * (deep dives put heading, bullets and source link into one summary).
 */
export function leadRepeatsBody(lead: string, bodyHtml: string): boolean {
  const start = normalise(lead);
  if (!start) return false;
  const body = bodyHtml.replace(LOOSE_TEXT, "");
  return (
    normalise(body).startsWith(start) ||
    normalise(body.replace(LEADING_HEADING, "")).startsWith(start)
  );
}
