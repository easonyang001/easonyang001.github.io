import { marked } from "marked";
import type { NewsRow } from "./contentConverters.js";
import { sanitizeRichText } from "./sanitize.js";
import { LANGUAGES, parseWeeklyBrief, renderWeeklyBrief, type Language, type WeeklyBrief } from "./weeklyBrief.js";

// Turns a news_drafts row into content_news entries. Shared by the admin
// approve endpoint and scripts/publish-news.ts so both publish the same thing.

const NEWS_CATEGORY = "Research Update";
const SUMMARY_MAX_CHARS = 500;
const TITLE_MAX_CHARS = 200;

// Read by src/lib/news/deepDiveDocument.ts on the site.
export const DEEP_DIVE_FORMAT = "mrama-deep-dive-v1";
const DEEP_DIVE_TITLE_PREFIX: Record<Language, string> = {
  "zh-TW": "論文精讀｜",
  en: "Paper Deep Dive | ",
  fr: "Analyse approfondie | ",
};

export type NewsEntry = NewsRow & { status: "published" };

export interface DraftRef {
  id: string;
  week_label: string;
}

// news_drafts no longer enforces one row per week_label (see migration 008)
// -- a manual --force run can add another draft for a week that already has
// one. The published slug is keyed off the draft id too, not just the week,
// so two drafts from the same week don't overwrite each other's News entry.
function shortDraftId(draftId: string): string {
  return draftId.replace(/-/g, "").slice(0, 8);
}

/** What every weekly brief slug of this week starts with. */
export function weeklySlugPrefix(weekLabel: string): string {
  return `weekly-quantum-news-${weekLabel.toLowerCase()}`;
}

export function weeklySlug(draft: DraftRef): string {
  return `${weeklySlugPrefix(draft.week_label)}-${shortDraftId(draft.id)}`;
}

export function deepDiveSlug(draft: DraftRef): string {
  return `weekly-quantum-paper-deep-dive-${draft.week_label.toLowerCase()}-${shortDraftId(draft.id)}`;
}

export function newsEntry(
  newsId: string,
  date: string,
  { title, summary, content }: { title: string; summary: string; content: string }
): NewsEntry {
  return {
    status: "published",
    news_id: newsId,
    date,
    category: NEWS_CATEGORY,
    title,
    summary,
    content,
    cover_image_url: null,
    related_project_id: null,
    related_publication_id: null,
    external_url: null,
  };
}

/**
 * literatureDeepDive is written to read as a complete, self-contained piece
 * (see the prompt), so a weekly brief also gets republished a second time as
 * its own standalone "Paper Deep Dive" News entry. Like the brief, its content
 * is JSON with every language; the row's own title and summary are Chinese.
 */
export async function briefToEntries(draft: DraftRef, brief: WeeklyBrief, date: string): Promise<NewsEntry[]> {
  const publishedBrief = await renderWeeklyBrief(brief);
  const primary = publishedBrief.translations["zh-TW"];
  const deepDive = (language: Language) => {
    const { title, summary, sections } = publishedBrief.translations[language];
    return {
      title: `${DEEP_DIVE_TITLE_PREFIX[language]}${title}`.slice(0, TITLE_MAX_CHARS),
      // From the draft: renderWeeklyBrief doesn't carry this field over.
      summary: brief.translations[language].deepDiveSummary?.trim() ?? summary.slice(0, SUMMARY_MAX_CHARS),
      content: sections.literatureDeepDive,
    };
  };
  return [
    newsEntry(weeklySlug(draft), date, {
      title: primary.title.slice(0, TITLE_MAX_CHARS),
      summary: primary.summary.slice(0, SUMMARY_MAX_CHARS),
      content: JSON.stringify(publishedBrief),
    }),
    newsEntry(deepDiveSlug(draft), date, {
      ...deepDive("zh-TW"),
      content: JSON.stringify({
        format: DEEP_DIVE_FORMAT,
        contentType: "html",
        translations: Object.fromEntries(LANGUAGES.map((language) => [language, deepDive(language)])),
      }),
    }),
  ];
}

/** First non-empty paragraph after the leading heading, stripped of markdown syntax. */
function extractSummary(markdown: string, fallback: string): string {
  const paragraphs = markdown
    .split(/\n\s*\n/)
    .map((p) => p.replace(/^#+\s*/, "").replace(/[*_`#]/g, "").trim())
    .filter((p) => p.length > 0 && !p.startsWith("["));

  const summary = paragraphs[0] || fallback;
  return summary.length > SUMMARY_MAX_CHARS ? `${summary.slice(0, SUMMARY_MAX_CHARS - 1)}…` : summary;
}

/** Everything approving a draft publishes. Throws when its weekly brief is invalid. */
export async function draftToEntries(
  draft: DraftRef & { title: string; content_md: string },
  date: string
): Promise<NewsEntry[]> {
  const brief = parseWeeklyBrief(draft.content_md);
  if (brief) return briefToEntries(draft, brief, date);
  return [
    newsEntry(weeklySlug(draft), date, {
      title: draft.title,
      summary: extractSummary(draft.content_md, draft.title),
      content: sanitizeRichText(await marked.parse(draft.content_md)),
    }),
  ];
}

/**
 * The published rows as they will be once the entries are saved in order,
 * newest first. An entry left behind by an earlier failed attempt is replaced
 * where it is.
 */
export function mergeEntries(published: NewsRow[], entries: NewsEntry[]): NewsRow[] {
  const rows = [...published];
  for (const entry of entries) {
    const index = rows.findIndex((row) => row.news_id === entry.news_id);
    if (index === -1) rows.unshift(entry);
    else rows[index] = entry;
  }
  return rows;
}
