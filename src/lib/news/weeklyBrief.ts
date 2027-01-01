export const WEEKLY_BRIEF_FORMAT = "mrama-weekly-brief-v1" as const;

export const WEEKLY_BRIEF_LANGUAGES = ["zh-TW", "en", "fr"] as const;
export type WeeklyBriefLanguage = (typeof WEEKLY_BRIEF_LANGUAGES)[number];

export const WEEKLY_BRIEF_SECTION_KEYS = ["weeklyNews", "selectedPapers", "literatureDeepDive"] as const;
export type WeeklyBriefSectionKey = (typeof WEEKLY_BRIEF_SECTION_KEYS)[number];

export interface WeeklyBriefTranslation {
  title: string;
  summary: string;
  // Introduction to literatureDeepDive, plain text. Optional: older drafts do
  // not have it, and the server then uses `summary` instead.
  deepDiveSummary?: string;
  // Question for the homepage block, plain text. Optional: older briefs do not
  // have it, and the homepage then picks its own headline.
  questionTitle?: string;
  sections: Record<WeeklyBriefSectionKey, string>;
  // Optional, not part of WeeklyBriefSectionKey: added after brief-format
  // articles were already published, so it must stay optional or those
  // already-stored records fail to parse. See
  // docs/architecture/news-automation.md Phase 4.
  conceptOfTheWeek?: string;
}

export interface WeeklyBriefDocument {
  format: typeof WEEKLY_BRIEF_FORMAT;
  contentType: "markdown" | "html";
  translations: Record<WeeklyBriefLanguage, WeeklyBriefTranslation>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

/**
 * `forEditing` also accepts empty strings (a field still to fill in), so the
 * editor can keep showing its form. Publishing must stay strict.
 */
export function parseWeeklyBrief(
  raw: string | null | undefined,
  { forEditing = false }: { forEditing?: boolean } = {},
): WeeklyBriefDocument | null {
  const isFilled = (field: unknown) => (forEditing ? typeof field === "string" : isNonEmptyString(field));
  if (!raw) return null;

  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }

  if (!isRecord(value) || value.format !== WEEKLY_BRIEF_FORMAT) return null;
  if (value.contentType !== "markdown" && value.contentType !== "html") return null;
  if (!isRecord(value.translations)) return null;

  for (const language of WEEKLY_BRIEF_LANGUAGES) {
    const translation = value.translations[language];
    if (!isRecord(translation) || !isFilled(translation.title) || !isFilled(translation.summary)) {
      return null;
    }
    if (translation.deepDiveSummary !== undefined && !isFilled(translation.deepDiveSummary)) {
      return null;
    }
    if (translation.questionTitle !== undefined && !isFilled(translation.questionTitle)) {
      return null;
    }
    if (!isRecord(translation.sections)) return null;
    for (const section of WEEKLY_BRIEF_SECTION_KEYS) {
      if (!isFilled(translation.sections[section])) return null;
    }
    if (translation.conceptOfTheWeek !== undefined && !isFilled(translation.conceptOfTheWeek)) {
      return null;
    }
  }

  return value as unknown as WeeklyBriefDocument;
}

export function serializeWeeklyBrief(brief: WeeklyBriefDocument): string {
  return JSON.stringify(brief, null, 2);
}

export const DEEP_DIVE_SUMMARY_MAX_CHARS = 300;
// Same limits as scripts/generation/brief.py.
export const QUESTION_TITLE_MAX_CHARS: Record<WeeklyBriefLanguage, number> = { "zh-TW": 36, en: 60, fr: 60 };

/** Counts characters like the generator's Python len(), not UTF-16 units. */
export function countChars(text: string): number {
  return [...text].length;
}

// Same rules as _MARKUP_PATTERNS in scripts/generation/brief.py.
const MARKUP_PATTERNS: Array<[string, RegExp]> = [
  [
    "連結或網址",
    /\[[^\]\n]*\]\s?[([]|https?:\/\/|\bftp:\/\/|\bmailto:|\bwww\.|\b[a-z0-9-]+\.(?:com|org|net|edu|gov|io|ai|dev)\/|\b10\.\d{4,9}\/\S/i,
  ],
  ["HTML", /<\/?[a-z][^<>]*>|<!--|&(?:#\w+|[a-z]{2,}\d*);/i],
  ["公式或 $ 符號", /\$|\\[A-Za-z([]/],
  [
    "Markdown 語法",
    /^\s*(?:[-*+\u2022]|\d{1,3}[.)])\s+|^\s*#{1,6}\s|^\s*(?:>|\||(?:[-*_=]\s*){3,}$)|`|\*\*|~~|\*(?=\S)[^*\n]*(?<=\S)\*|(?<![A-Za-z0-9_])_+(?=[^\s_])[^\n]*?(?<=[^\s_])_+(?![A-Za-z0-9_])/m,
  ],
];

/** Names the first kind of markup found in a plain-text field, or null. */
export function findMarkup(text: string): string | null {
  return MARKUP_PATTERNS.find(([, pattern]) => pattern.test(text))?.[0] ?? null;
}
