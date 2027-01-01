import { isStructuredContent } from "./contentRules.js";
import { DEEP_DIVE_FORMAT } from "./newsEntries.js";
import { sanitizeRichText } from "./sanitize.js";
import { LANGUAGES, parseWeeklyBrief } from "./weeklyBrief.js";

// Weekly briefs and deep dives are stored in content_news as JSON with HTML
// fields inside. Sanitizing the whole string as HTML would corrupt the JSON.

type Fields = Record<string, unknown>;

const isRecord = (value: unknown): value is Fields =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const isText = (value: unknown): value is string => typeof value === "string" && value.trim().length > 0;

/** The objects of a brief or deep dive that hold HTML, with the keys it is under. Throws when the structure is wrong. */
function htmlFields(raw: string, document: unknown): [Fields, string[]][] {
  const brief = parseWeeklyBrief(raw);
  // Published entries hold HTML; the site would show markdown as it is.
  if (!isRecord(document) || document.contentType !== "html") throw new Error("contentType must be html");
  const translations = document.translations as Record<string, Fields>;

  if (brief) {
    return LANGUAGES.flatMap((language): [Fields, string[]][] => {
      const translation = translations[language];
      return [
        [translation.sections as Fields, ["weeklyNews", "selectedPapers", "literatureDeepDive"]],
        [translation, translation.conceptOfTheWeek === undefined ? [] : ["conceptOfTheWeek"]],
      ];
    });
  }

  if (document.format !== DEEP_DIVE_FORMAT) throw new Error("Unknown format");
  return LANGUAGES.map((language) => {
    const translation = isRecord(translations) ? translations[language] : undefined;
    if (!isRecord(translation) || ![translation.title, translation.summary, translation.content].every(isText)) {
      throw new Error(`Deep dive ${language} is incomplete`);
    }
    return [translation, ["content"]];
  });
}

/**
 * Sanitizes a News entry's content before it is stored. JSON whose HTML is
 * already clean comes back as the same string. Throws when content that
 * should be a weekly brief or a deep dive is not a valid one.
 */
export function sanitizeNewsContent(raw: string): string {
  if (!isStructuredContent(raw)) return sanitizeRichText(raw);

  const document: unknown = JSON.parse(raw);
  let changed = false;
  for (const [holder, keys] of htmlFields(raw, document)) {
    for (const key of keys) {
      const clean = sanitizeRichText(holder[key] as string);
      if (!isText(clean)) throw new Error(`${key} has no content left after sanitizing`);
      if (clean !== holder[key]) changed = true;
      holder[key] = clean;
    }
  }
  return changed ? JSON.stringify(document) : raw;
}
