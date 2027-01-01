import type { NewsItem } from "../../types/index.ts";
import { toPlainText } from "../plainText.ts";
import { parseWeeklyBrief } from "./weeklyBrief.ts";

// Set by deepDiveSlug and weeklySlug in server/src/newsEntries.ts when a draft
// is published. What follows the prefix is the same for both entries of a draft.
export const DEEP_DIVE_SLUG_PREFIX = "weekly-quantum-paper-deep-dive-";
const WEEKLY_SLUG_PREFIX = "weekly-quantum-news-";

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

/** The `questionTitle` in the weekly brief published together with this deep dive. */
function findQuestionTitle(items: readonly NewsItem[], deepDive: NewsItem): string {
  const slug = deepDive.slug.replace(DEEP_DIVE_SLUG_PREFIX, WEEKLY_SLUG_PREFIX);
  const brief = parseWeeklyBrief(items.find((item) => item.slug === slug)?.content);
  return toPlainText(brief?.translations["zh-TW"].questionTitle ?? "").trim();
}

/**
 * The newest paper deep dive, as a headline and one line. Every word is
 * published text: the brief's `questionTitle` if set, else a question found in
 * the entry's title or summary, else the entry's own title.
 */
export function getWeeklyQuestion(items: readonly NewsItem[]): WeeklyQuestion | null {
  const latest = items
    .filter((item) => item.slug.startsWith(DEEP_DIVE_SLUG_PREFIX))
    .reduce<NewsItem | null>((best, item) => (best && best.date > item.date ? best : item), null);
  if (!latest) return null;

  const title = toPlainText(latest.title);
  const questionTitle = findQuestionTitle(items, latest);
  const summary = sentences(latest.summary);
  const question = !questionTitle && isQuestion(title) ? undefined : summary.find(isQuestion);

  return {
    headline: questionTitle || (question ? withoutLabel(question) : title),
    line: summary.find((sentence) => sentence !== question) ?? null,
    href: `/news/${latest.slug}`,
  };
}
