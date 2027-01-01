import type { NewsItem } from "../../types/index.ts";
import { toPlainText } from "../plainText.ts";

// Set by deepDiveSlug in server/src/newsEntries.ts when a draft is published.
export const DEEP_DIVE_SLUG_PREFIX = "weekly-quantum-paper-deep-dive-";

export interface WeeklyQuestion {
  headline: string;
  line: string | null;
  href: string;
}

/** Complete sentences only: unpunctuated lines (paper titles) are skipped. */
function sentences(text: string): string[] {
  return text
    .split("\n")
    .map(toPlainText)
    .flatMap((line) => line.match(/.+?(?:[。！？]|[.!?](?=\s|$))/g) ?? [])
    .map((sentence) => sentence.trim());
}

const isQuestion = (text: string) => /[?？]$/.test(text);
// "研究問題：如何…？" → "如何…？"
const withoutLabel = (text: string) => text.replace(/^[^：:。]{1,12}[：:]\s*/, "");

/**
 * The newest paper deep dive, as a headline and one line. Every word comes from
 * the entry: its `questionTitle` if set, else a question found in the title or
 * summary, else the entry's own title.
 */
export function getWeeklyQuestion(items: readonly NewsItem[]): WeeklyQuestion | null {
  const latest = items
    .filter((item) => item.slug.startsWith(DEEP_DIVE_SLUG_PREFIX))
    .reduce<NewsItem | null>((best, item) => (best && best.date > item.date ? best : item), null);
  if (!latest) return null;

  const title = toPlainText(latest.title);
  const questionTitle = toPlainText(latest.questionTitle ?? "").trim();
  const summary = sentences(latest.summary);
  const question = !questionTitle && isQuestion(title) ? undefined : summary.find(isQuestion);

  return {
    headline: questionTitle || (question ? withoutLabel(question) : title),
    line: summary.find((sentence) => sentence !== question) ?? null,
    href: `/news/${latest.slug}`,
  };
}
