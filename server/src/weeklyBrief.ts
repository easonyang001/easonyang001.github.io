import { marked } from "marked";
import { sanitizeRichText } from "./sanitize.js";

const FORMAT = "mrama-weekly-brief-v1" as const;
export const LANGUAGES = ["zh-TW", "en", "fr"] as const;
const SECTIONS = ["weeklyNews", "selectedPapers", "literatureDeepDive"] as const;

export type Language = (typeof LANGUAGES)[number];
type Section = (typeof SECTIONS)[number];

interface Translation {
  title: string;
  summary: string;
  // Plain-text introduction for the standalone deep-dive entry. Optional:
  // older drafts don't have it. Only read at publish time, so
  // renderWeeklyBrief leaves it out of the published brief.
  deepDiveSummary?: string;
  // Plain-text question for the homepage block, which reads it from the
  // published brief. Optional: older drafts don't have it.
  questionTitle?: string;
  sections: Record<Section, string>;
  // Optional, not part of `Section`/`SECTIONS`: added after brief-format
  // articles were already published, so it must stay optional or those
  // already-stored records fail validation and mis-render. See
  // docs/architecture/news-automation.md Phase 4.
  conceptOfTheWeek?: string;
}

export interface WeeklyBrief {
  format: typeof FORMAT;
  contentType: "markdown" | "html";
  translations: Record<Language, Translation>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isText(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isTextWithin(value: unknown, maxLength: number): value is string {
  return isText(value) && value.length <= maxLength;
}

export function parseWeeklyBrief(raw: string): WeeklyBrief | null {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    if (raw.trimStart().startsWith("{")) throw new Error("Weekly brief contains invalid JSON");
    return null;
  }
  if (!isRecord(value) || value.format !== FORMAT) return null;
  if (value.contentType !== "markdown" && value.contentType !== "html") {
    throw new Error("Weekly brief has an invalid contentType");
  }
  if (!isRecord(value.translations)) throw new Error("Weekly brief translations are missing");

  for (const language of LANGUAGES) {
    const translation = value.translations[language];
    if (!isRecord(translation) || !isTextWithin(translation.title, 200) || !isTextWithin(translation.summary, 500)) {
      throw new Error(`Weekly brief ${language} title or summary is missing`);
    }
    if (translation.deepDiveSummary !== undefined && !isTextWithin(translation.deepDiveSummary, 500)) {
      throw new Error(`Weekly brief ${language}.deepDiveSummary must be 1-500 characters when present`);
    }
    if (translation.questionTitle !== undefined && !isTextWithin(translation.questionTitle, 60)) {
      throw new Error(`Weekly brief ${language}.questionTitle must be 1-60 characters when present`);
    }
    if (!isRecord(translation.sections)) throw new Error(`Weekly brief ${language} sections are missing`);
    for (const section of SECTIONS) {
      if (!isText(translation.sections[section])) {
        throw new Error(`Weekly brief ${language}.${section} is missing`);
      }
    }
    if (translation.conceptOfTheWeek !== undefined && !isText(translation.conceptOfTheWeek)) {
      throw new Error(`Weekly brief ${language}.conceptOfTheWeek must be a non-empty string when present`);
    }
  }
  return value as unknown as WeeklyBrief;
}

// Code is matched first so a "$" inside it can never pair with one outside.
const CODE = [
  "^[ \\t]*(?<fence>`{3,}|~{3,})[^\\n]*\\n[\\s\\S]*?(?:^[ \\t]*\\k<fence>[`~]*[ \\t\\r]*$|(?![\\s\\S]))",
  "(?<!`)(?<ticks>`+)(?!`)(?:(?!\\n[ \\t\\r]*\\n)[\\s\\S])+?(?<!`)\\k<ticks>(?!`)",
].join("|");

// Every form needs its closing delimiter before the next blank line. "$…$"
// also has to hug its content and stand apart from letters and digits, so
// amounts such as "$5 million to $3 billion" or "US$5" stay plain text.
const TEX = [
  "\\$\\$(?:\\\\.|(?!\\n[ \\t\\r]*\\n)[^$\\\\]|\\\\\\n)+?\\$\\$",
  "\\\\\\[(?:(?!\\n[ \\t\\r]*\\n)[\\s\\S])+?\\\\\\]",
  "\\\\\\((?:(?!\\n[ \\t\\r]*\\n)[\\s\\S])+?\\\\\\)",
  "(?<![\\w$])\\$(?![\\s$])(?:\\\\.|(?!\\n[ \\t\\r]*\\n)[^$\\\\])+?(?<!\\s)\\$(?![\\w$])",
].join("|");

// The last alternative skips other backslash escapes ("\$", "\\").
const CODE_OR_TEX = new RegExp(`${CODE}|(?<tex>${TEX})|\\\\[^\\n]`, "gm");

const HTML_ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (char) => HTML_ESCAPES[char]);
}

// marked drops TeX backslashes and reads "_" / "*" as emphasis, so formulas
// are swapped for plain-word placeholders while it runs. They go back in
// escaped and before sanitizing: the sanitizer still sees the final HTML.
async function markdownToHtml(markdown: string): Promise<string> {
  let prefix = "TEXPLACEHOLDER";
  while (markdown.includes(prefix)) prefix += "X";

  const formulas: string[] = [];
  const protectedMarkdown = markdown.replace(CODE_OR_TEX, (match, ...args) => {
    const groups = args[args.length - 1] as { tex?: string };
    if (groups.tex === undefined) return match;
    formulas.push(match);
    return `${prefix}N${formulas.length - 1}E`;
  });

  const html = await marked.parse(protectedMarkdown);
  const restored = html.replace(new RegExp(`${prefix}N(\\d+)E`, "g"), (_, index) => escapeHtml(formulas[Number(index)]));
  return sanitizeRichText(restored);
}

export async function renderWeeklyBrief(brief: WeeklyBrief): Promise<WeeklyBrief> {
  if (brief.contentType !== "markdown") return brief;

  const translations = {} as Record<Language, Translation>;
  for (const language of LANGUAGES) {
    const source = brief.translations[language];
    const sections = {} as Record<Section, string>;
    for (const section of SECTIONS) {
      sections[section] = await markdownToHtml(source.sections[section]);
    }
    translations[language] = {
      title: source.title.trim(),
      summary: source.summary.trim(),
      ...(source.questionTitle !== undefined && { questionTitle: source.questionTitle.trim() }),
      sections,
      ...(source.conceptOfTheWeek !== undefined && {
        conceptOfTheWeek: await markdownToHtml(source.conceptOfTheWeek),
      }),
    };
  }

  return { format: FORMAT, contentType: "html", translations };
}
