import { useEffect, useState } from "react";
import { DRAFT_LANGUAGES, previewNewsDraft, type PreviewEntry } from "../../lib/admin/newsDrafts.ts";
import { parseDeepDive } from "../../lib/news/deepDiveDocument.ts";
import { leadRepeatsBody } from "../../lib/news/leadRepeatsBody.ts";
import { parseWeeklyBrief, WEEKLY_BRIEF_SECTION_KEYS, type WeeklyBriefLanguage } from "../../lib/news/weeklyBrief.ts";
import { toPlainText } from "../../lib/plainText.ts";
import { CONCEPT_OF_THE_WEEK_LABEL, SECTION_LABELS } from "../news/briefLabels.ts";
import RichText from "../news/RichText.tsx";
import { Segmented, SegmentedButton } from "../Segmented.tsx";
import Button from "./ui/Button.tsx";
import InlineAlert from "./ui/InlineAlert.tsx";

/** `body` is where the article starts: as on the site, a summary that only repeats it is left out. */
function PreviewHeader({ title, summary, body }: { title: string; summary: string; body: string }) {
  const lead = toPlainText(summary);
  return (
    <header className="border-b border-border pb-8">
      <h3 className="text-h2 text-text-primary">{title}</h3>
      {!leadRepeatsBody(lead, body) && <p className="mt-4 max-w-prose text-body-lg text-text-secondary">{lead}</p>}
    </header>
  );
}

function PreviewEntries({ entries: [entry, deepDive] }: { entries: PreviewEntry[] }) {
  const [language, setLanguage] = useState<WeeklyBriefLanguage>("zh-TW");
  const brief = parseWeeklyBrief(entry.content);
  if (!brief) {
    return (
      <article>
        <PreviewHeader title={entry.title} summary={entry.summary} body={entry.content} />
        <RichText html={entry.content} />
      </article>
    );
  }

  const { title, summary, sections, conceptOfTheWeek } = brief.translations[language];
  const deepDiveText = deepDive && (parseDeepDive(deepDive.content)?.[language] ?? deepDive);
  return (
    <div className="space-y-8">
      <div role="group" aria-label="預覽的語言">
        <Segmented>
          {DRAFT_LANGUAGES.map(({ key, label }) => (
            <SegmentedButton key={key} active={language === key} onClick={() => setLanguage(key)}>
              {label}
            </SegmentedButton>
          ))}
        </Segmented>
      </div>
      <article lang={language}>
        <PreviewHeader title={title} summary={summary} body={sections.weeklyNews} />
        {WEEKLY_BRIEF_SECTION_KEYS.map((key) => (
          <section key={key} className="border-b border-border py-8">
            <h3 className="text-h3 text-text-primary">{SECTION_LABELS[language][key]}</h3>
            <RichText html={sections[key]} briefLanguage={language} />
          </section>
        ))}
        {conceptOfTheWeek && (
          <section className="border-b border-border py-8">
            <h3 className="text-h3 text-text-primary">{CONCEPT_OF_THE_WEEK_LABEL[language]}</h3>
            <RichText html={conceptOfTheWeek} />
          </section>
        )}
      </article>
      {deepDiveText && (
        <section>
          <h3 className="text-h4 text-text-primary">另外發布的論文精讀</h3>
          <div lang={language}>
            <p className="mt-3 text-body text-text-primary">{deepDiveText.title}</p>
            <p className="mt-2 max-w-prose text-body text-text-secondary">{toPlainText(deepDiveText.summary)}</p>
          </div>
          <p className="mt-2 text-small text-text-secondary">內文與上方的「{SECTION_LABELS[language].literatureDeepDive}」相同。</p>
        </section>
      )}
    </div>
  );
}

interface DraftPreviewProps {
  token: string;
  id: string;
  title: string;
  contentMd: string;
}

/** The draft, saved or not, as the backend would publish it. Mount it to load a new preview. */
export default function DraftPreview({ token, id, title, contentMd }: DraftPreviewProps) {
  const [entries, setEntries] = useState<PreviewEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    setError(null);
    previewNewsDraft(token, id, { title, content_md: contentMd }).then(
      (preview) => current && setEntries(preview.entries),
      (err) => current && setError(err instanceof Error ? err.message : String(err)),
    );
    return () => {
      current = false;
    };
    // Not keyed on token: logging in again does not change the preview.
  }, [id, title, contentMd, attempt]);

  if (error) {
    return (
      <div className="space-y-4">
        <InlineAlert title="無法產生預覽">{error}</InlineAlert>
        <Button variant="secondary" onClick={() => setAttempt((n) => n + 1)}>
          重試
        </Button>
      </div>
    );
  }
  if (!entries) {
    return (
      <p role="status" className="text-small text-text-secondary">
        產生預覽中…
      </p>
    );
  }
  return <PreviewEntries entries={entries} />;
}
