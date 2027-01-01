import { useState } from "react";
import { Segmented, SegmentedButton } from "../Segmented.tsx";
import Field from "./ui/Field.tsx";
import Textarea from "./ui/Textarea.tsx";
import TextInput from "./ui/TextInput.tsx";
import {
  countChars,
  DEEP_DIVE_SUMMARY_MAX_CHARS,
  findMarkup,
  QUESTION_TITLE_MAX_CHARS,
  serializeWeeklyBrief,
  type WeeklyBriefDocument,
  type WeeklyBriefLanguage,
  type WeeklyBriefSectionKey,
} from "../../lib/news/weeklyBrief.ts";

const LANGUAGES: Array<{ key: WeeklyBriefLanguage; label: string }> = [
  { key: "zh-TW", label: "中文" },
  { key: "en", label: "English" },
  { key: "fr", label: "Français" },
];

const SECTIONS: Array<{ key: WeeklyBriefSectionKey; label: string }> = [
  { key: "weeklyNews", label: "本週新聞" },
  { key: "selectedPapers", label: "精選論文" },
  { key: "literatureDeepDive", label: "論文文獻精讀" },
];

function plainTextError(value: string, maxChars: number): string | undefined {
  const markup = findMarkup(value);
  if (markup) return `只能填純文字，請移除：${markup}。`;
  if (countChars(value) > maxChars) return `請縮短到 ${maxChars} 字以內。`;
}

function questionTitleError(value: string, maxChars: number): string | undefined {
  const error = plainTextError(value, maxChars);
  if (error) return error;
  if (value.trim() && !/[?？]$/.test(value.trim())) return "請用問號結尾。";
}

const requiredError = (value: string) => (value.trim() ? undefined : "必填");

interface Props {
  brief: WeeklyBriefDocument;
  disabled: boolean;
  onChange: (serialized: string, primaryTitle: string) => void;
}

export default function WeeklyBriefEditor({ brief, disabled, onChange }: Props) {
  const [language, setLanguage] = useState<WeeklyBriefLanguage>("zh-TW");
  const translation = brief.translations[language];
  const deepDiveSummary = translation.deepDiveSummary ?? "";
  const questionTitle = translation.questionTitle ?? "";
  const questionTitleMaxChars = QUESTION_TITLE_MAX_CHARS[language];

  const updateField = (field: "title" | "summary", value: string) => {
    const next = structuredClone(brief);
    next.translations[language][field] = value;
    onChange(serializeWeeklyBrief(next), next.translations["zh-TW"].title);
  };

  const updateOptionalField = (field: "deepDiveSummary" | "questionTitle", value: string) => {
    const next = structuredClone(brief);
    // A present-but-empty value is invalid, so clearing the field removes it.
    if (value.trim()) next.translations[language][field] = value;
    else delete next.translations[language][field];
    onChange(serializeWeeklyBrief(next), next.translations["zh-TW"].title);
  };

  const updateSection = (section: WeeklyBriefSectionKey, value: string) => {
    const next = structuredClone(brief);
    next.translations[language].sections[section] = value;
    onChange(serializeWeeklyBrief(next), next.translations["zh-TW"].title);
  };

  // conceptOfTheWeek is optional and lives outside `sections` (see
  // docs/architecture/news-automation.md Phase 4), so it needs its own
  // setter rather than fitting updateSection.
  const updateConcept = (value: string) => {
    const next = structuredClone(brief);
    if (value.trim()) next.translations[language].conceptOfTheWeek = value;
    else delete next.translations[language].conceptOfTheWeek;
    onChange(serializeWeeklyBrief(next), next.translations["zh-TW"].title);
  };

  return (
    <div className="space-y-6">
      <div role="group" aria-label="編輯的語言">
        <Segmented>
          {LANGUAGES.map((item) => (
            <SegmentedButton key={item.key} active={language === item.key} onClick={() => setLanguage(item.key)}>
              {item.label}
            </SegmentedButton>
          ))}
        </Segmented>
      </div>

      <Field label="標題" error={requiredError(translation.title)}>
        <TextInput
          value={translation.title}
          disabled={disabled}
          onChange={(event) => updateField("title", event.target.value)}
        />
      </Field>

      <Field label="摘要" error={requiredError(translation.summary)}>
        <Textarea
          rows={3}
          value={translation.summary}
          disabled={disabled}
          onChange={(event) => updateField("summary", event.target.value)}
        />
      </Field>

      <Field
        label="論文精讀摘要"
        hint={`${countChars(deepDiveSummary)}／${DEEP_DIVE_SUMMARY_MAX_CHARS} 字，純文字。留空時改用本週摘要。`}
        error={plainTextError(deepDiveSummary, DEEP_DIVE_SUMMARY_MAX_CHARS)}
      >
        <Textarea
          rows={3}
          value={deepDiveSummary}
          disabled={disabled}
          onChange={(event) => updateOptionalField("deepDiveSummary", event.target.value)}
        />
      </Field>

      <Field
        label="問句標題"
        hint={`${countChars(questionTitle)}／${questionTitleMaxChars} 字，純文字。改寫論文的研究問題，用於首頁；留空時首頁改用精讀摘要的問句或精讀標題。`}
        error={questionTitleError(questionTitle, questionTitleMaxChars)}
      >
        <TextInput
          value={questionTitle}
          disabled={disabled}
          onChange={(event) => updateOptionalField("questionTitle", event.target.value)}
        />
      </Field>

      {SECTIONS.map((section) => (
        <Field key={section.key} label={section.label} error={requiredError(translation.sections[section.key])}>
          <Textarea
            rows={10}
            value={translation.sections[section.key]}
            disabled={disabled}
            onChange={(event) => updateSection(section.key, event.target.value)}
            className="font-mono"
          />
        </Field>
      ))}

      <Field label="本週概念（選填）">
        <Textarea
          rows={10}
          value={translation.conceptOfTheWeek ?? ""}
          disabled={disabled}
          onChange={(event) => updateConcept(event.target.value)}
          className="font-mono"
        />
      </Field>
    </div>
  );
}
