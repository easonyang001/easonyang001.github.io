import { WEEKLY_BRIEF_LANGUAGES, type WeeklyBriefLanguage } from "./weeklyBrief.ts";

// Written by briefToEntries in server/src/newsEntries.ts.
export const DEEP_DIVE_FORMAT = "mrama-deep-dive-v1" as const;

export interface DeepDiveTranslation {
  title: string;
  summary: string;
  /** HTML. */
  content: string;
}

export type DeepDiveTranslations = Partial<Record<WeeklyBriefLanguage, DeepDiveTranslation>>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isText = (value: unknown): value is string => typeof value === "string" && value.trim().length > 0;

/**
 * The translations of a published deep dive, without any that is missing or
 * incomplete. Null when none is usable, and for the Chinese-only entries
 * published before this format, whose content is plain HTML.
 */
export function parseDeepDive(raw: string | null | undefined): DeepDiveTranslations | null {
  let value: unknown;
  try {
    value = JSON.parse(raw ?? "");
  } catch {
    return null;
  }
  if (!isRecord(value) || value.format !== DEEP_DIVE_FORMAT || !isRecord(value.translations)) return null;

  const translations: DeepDiveTranslations = {};
  for (const language of WEEKLY_BRIEF_LANGUAGES) {
    const translation = value.translations[language];
    if (!isRecord(translation)) continue;
    const { title, summary, content } = translation;
    if (isText(title) && isText(summary) && isText(content)) translations[language] = { title, summary, content };
  }
  return Object.keys(translations).length > 0 ? translations : null;
}
