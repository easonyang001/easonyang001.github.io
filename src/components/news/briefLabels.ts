import type { WeeklyBriefLanguage, WeeklyBriefSectionKey } from "../../lib/news/weeklyBrief.ts";

export const SECTION_LABELS: Record<WeeklyBriefLanguage, Record<WeeklyBriefSectionKey, string>> = {
  "zh-TW": { weeklyNews: "本週新聞", selectedPapers: "精選論文", literatureDeepDive: "論文文獻精讀" },
  en: { weeklyNews: "Weekly News", selectedPapers: "Selected Papers", literatureDeepDive: "Literature Deep Dive" },
  fr: {
    weeklyNews: "Actualités de la semaine",
    selectedPapers: "Articles sélectionnés",
    literatureDeepDive: "Analyse approfondie",
  },
};

// Not part of WeeklyBriefSectionKey/SECTION_KEYS: conceptOfTheWeek is
// optional (added after brief-format articles were already published, see
// docs/architecture/news-automation.md Phase 4), so it has its own
// label rather than being folded into SECTION_LABELS, which assumes every key
// is always present.
export const CONCEPT_OF_THE_WEEK_LABEL: Record<WeeklyBriefLanguage, string> = {
  "zh-TW": "本週概念",
  en: "Concept of the Week",
  fr: "Concept de la semaine",
};
