import { useMemo, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { CONCEPT_OF_THE_WEEK_LABEL, SECTION_LABELS } from "../components/news/briefLabels.ts";
import RichText, { RICH_TEXT_CLASS } from "../components/news/RichText.tsx";
import WeeklyBriefLayout, { type BriefSection } from "../components/news/WeeklyBriefLayout.tsx";
import { Segmented, SegmentedButton } from "../components/Segmented.tsx";
import { news } from "../data/news.ts";
import { toPlainText } from "../lib/plainText.ts";
import { sanitizeRichText } from "../lib/sanitize.ts";
import { useSeo } from "../lib/seo/useSeo.ts";
import { PREPRINT_LABEL, splitAtHeadings } from "../lib/news/briefItems.ts";
import { parseDeepDive, type DeepDiveTranslations } from "../lib/news/deepDiveDocument.ts";
import { readDeepDivePapers } from "../lib/news/deepDivePapers.ts";
import { leadRepeatsBody } from "../lib/news/leadRepeatsBody.ts";
import {
  parseWeeklyBrief,
  type WeeklyBriefDocument,
  type WeeklyBriefLanguage,
  type WeeklyBriefSectionKey,
} from "../lib/news/weeklyBrief.ts";
import { DEEP_DIVE_SLUG_PREFIX } from "../lib/news/weeklyQuestion.ts";
import type { NewsItem } from "../types/index.ts";
import NotFoundPage from "./NotFoundPage.tsx";

const LANGUAGE_OPTIONS: Array<{ key: WeeklyBriefLanguage; label: string }> = [
  { key: "zh-TW", label: "中文" },
  { key: "en", label: "English" },
  { key: "fr", label: "Français" },
];

const SECTION_KEYS: WeeklyBriefSectionKey[] = ["weeklyNews", "selectedPapers", "literatureDeepDive"];

// URL anchors, the same in every language.
const SECTION_IDS: Record<WeeklyBriefSectionKey, string> = {
  weeklyNews: "weekly-news",
  selectedPapers: "selected-papers",
  literatureDeepDive: "deep-dive",
};

// Non-brief articles start their own headings at h3; an sr-only h2 keeps the
// outline from skipping a level (h1 -> h3) when the body has no h2 of its own.
function PlainArticle({ html, lang }: { html: string; lang?: WeeklyBriefLanguage }) {
  return (
    <article lang={lang} className="py-10">
      {!/<h2[\s>]/i.test(html) && <h2 className="sr-only">Article</h2>}
      <RichText html={html} />
    </article>
  );
}

function BriefArticle({ slug, brief, language }: { slug: string; brief: WeeklyBriefDocument; language: WeeklyBriefLanguage }) {
  const { sections: content, conceptOfTheWeek } = brief.translations[language];
  const sections: BriefSection[] = SECTION_KEYS.map((key) => ({
    id: SECTION_IDS[key],
    label: SECTION_LABELS[language][key],
    body: <RichText html={content[key]} briefLanguage={language} />,
  }));
  if (conceptOfTheWeek) {
    sections.push({
      id: "concept",
      label: CONCEPT_OF_THE_WEEK_LABEL[language],
      body: <RichText html={conceptOfTheWeek} />,
    });
  }
  return <WeeklyBriefLayout slug={slug} language={language} sections={sections} />;
}

// The first weekly entry predates the brief format: one Chinese article whose
// h3 headings are its sections.
function EarlyBriefArticle({ slug, html }: { slug: string; html: string }) {
  const { intro, sections } = useMemo(() => splitAtHeadings(sanitizeRichText(html)), [html]);
  if (sections.length === 0) return <PlainArticle html={html} />;
  return (
    <WeeklyBriefLayout
      slug={slug}
      language="zh-TW"
      intro={intro.trim() && <RichText html={intro} />}
      sections={sections.map((section, index) => ({
        id: `section-${index + 1}`,
        label: section.label,
        body: <RichText html={section.html} briefLanguage="zh-TW" />,
      }))}
    />
  );
}

// Each paper of a deep dive is laid out as a handout page: title and source,
// then the fields its text names, and nothing else.
function DeepDiveArticle({ html, language }: { html: string; language: WeeklyBriefLanguage }) {
  const papers = useMemo(() => readDeepDivePapers(sanitizeRichText(html)), [html]);
  if (!papers) return <PlainArticle html={html} lang={language} />;
  return (
    <article lang={language} className="journal-handout mt-8 rounded-lg bg-stone-50 px-5 py-6 text-slate-950 sm:px-8 lg:grid lg:grid-cols-[minmax(0,1fr)_17rem] lg:items-start lg:gap-x-10 lg:p-10">
      <nav aria-labelledby="journal-contents" className="rounded-md bg-slate-900 p-5 text-slate-100 lg:sticky lg:top-36 lg:col-start-2 lg:row-start-1">
        <h2 id="journal-contents" className="font-semibold">{{ "zh-TW": "論文目錄", en: "Papers", fr: "Articles" }[language]}</h2>
        <ol className="mt-3 list-decimal space-y-3 pl-5 text-small">
          {papers.map((paper, index) => (
            <li key={index}><a href={`#paper-${index + 1}`} className="hover:underline">{toPlainText(paper.titleHtml)}</a></li>
          ))}
        </ol>
      </nav>
      <div className="min-w-0 lg:col-start-1 lg:row-start-1">
      {papers.map((paper, index) => (
        <section
          key={index}
          aria-labelledby={`paper-${index + 1}`}
          className="border-b border-border py-10 last:border-b-0 md:py-12"
        >
          <h2 id={`paper-${index + 1}`} className="scroll-mt-40 max-w-prose text-h3 text-text-primary md:text-h2">
            <RichText as="span" html={paper.titleHtml} className="" />
          </h2>
          {paper.source && (
            <p className="mt-3 flex flex-wrap items-center gap-x-3 text-small font-medium text-text-secondary">
              {paper.source.isPreprint && <span>{PREPRINT_LABEL[language]}</span>}
              <a
                href={paper.source.href}
                className="inline-flex min-h-11 items-center text-accent-hover underline underline-offset-2 transition-colors duration-150 hover:text-text-primary"
              >
                {paper.source.label}
                <span aria-hidden="true">&nbsp;↗</span>
              </a>
            </p>
          )}
          {paper.points.length > 0 ? (
            <div className="mt-6 md:mt-8">
              {paper.points.map((point, pointIndex) => (
                <div
                  key={pointIndex}
                  className="border-t border-border py-4 md:grid md:grid-cols-[7rem_minmax(0,1fr)] md:gap-x-4 md:py-6"
                >
                  <h3 className="text-h4 leading-relaxed text-text-primary">{point.label}</h3>
                  <RichText html={point.html} className={`mt-2 md:mt-0 ${RICH_TEXT_CLASS}`} />
                </div>
              ))}
            </div>
          ) : (
            <RichText html={paper.bodyHtml} />
          )}
        </section>
      ))}
      </div>
    </article>
  );
}

interface ArticleProps {
  item: NewsItem;
  brief: WeeklyBriefDocument | null;
  deepDive: DeepDiveTranslations | null;
}

function Article({ item, brief, deepDive }: ArticleProps) {
  const [selected, setLanguage] = useState<WeeklyBriefLanguage>("zh-TW");
  // Older deep dives have no translations: they are Chinese, without a switch.
  const translations = brief?.translations ?? deepDive;
  const languages = LANGUAGE_OPTIONS.filter((option) => translations?.[option.key]);
  const language = languages.find((option) => option.key === selected)?.key ?? languages[0]?.key ?? "zh-TW";
  const translation = translations?.[language];
  const title = brief?.translations[language].questionTitle || translation?.title || item.title;
  const summary = toPlainText(translation?.summary ?? item.summary);
  const isWeekly = brief !== null || item.slug.startsWith("weekly-quantum-news-");
  const isDeepDive = item.slug.startsWith(DEEP_DIVE_SLUG_PREFIX);
  const deepDiveHtml = deepDive?.[language]?.content ?? item.content ?? "";
  const showLead = !leadRepeatsBody(summary, brief?.translations[language].sections.weeklyNews ?? deepDiveHtml);
  const companionSlug = isDeepDive
    ? item.slug.replace(DEEP_DIVE_SLUG_PREFIX, "weekly-quantum-news-")
    : item.slug.replace("weekly-quantum-news-", DEEP_DIVE_SLUG_PREFIX);
  const companion = companionSlug !== item.slug && news.find((candidate) => candidate.slug === companionSlug && candidate.content);

  useSeo({ title, description: summary, path: `/news/${item.slug}` });

  return (
    <div className="section-container section-container--page !max-w-[1440px]">
      <div className="flex items-center justify-between gap-4">
        <Link
          to="/news"
          aria-label="Back to news"
          className="relative inline-flex items-center gap-2 text-small font-medium text-text-secondary transition-colors hover:text-text-primary after:absolute after:inset-x-0 after:-top-3 after:-bottom-4 md:after:hidden"
        >
          <ArrowLeft aria-hidden="true" size={17} />
          News
        </Link>
        {languages.length > 1 && (
          <div role="group" aria-label="Article language">
            <Segmented>
              {languages.map((option) => (
                <SegmentedButton
                  key={option.key}
                  active={language === option.key}
                  onClick={() => setLanguage(option.key)}
                >
                  {option.label}
                </SegmentedButton>
              ))}
            </Segmented>
          </div>
        )}
      </div>

      <header className={`mt-10 border-b border-border pb-10 ${isWeekly || isDeepDive ? "" : "max-w-4xl"}`}>
        <div className="flex flex-wrap items-center gap-3 text-small text-text-secondary">
          <time dateTime={item.date}>
            {new Date(item.date).toLocaleDateString(language === "zh-TW" ? "zh-TW" : language, {
              year: "numeric",
              month: "long",
              day: "numeric",
            })}
          </time>
          <span aria-hidden="true">&middot;</span>
          <span className="text-accent">{item.category}</span>
        </div>
        <h1 className="mt-4 max-w-4xl text-h2 md:text-h2-lg text-text-primary">{title}</h1>
        {showLead && <p className="mt-5 max-w-prose text-body-lg text-text-secondary">{summary}</p>}
        {companion && (
          <Link to={`/news/${companion.slug}`} className="mt-5 inline-block text-small font-medium text-accent underline underline-offset-4">
            {isDeepDive ? { "zh-TW": "閱讀同期週報", en: "Read the weekly brief", fr: "Lire le bulletin" }[language] : { "zh-TW": "閱讀同期論文精讀", en: "Read the companion Journal Club", fr: "Lire le Journal Club" }[language]}
          </Link>
        )}
      </header>

      {brief ? (
        <BriefArticle slug={item.slug} brief={brief} language={language} />
      ) : isWeekly ? (
        <EarlyBriefArticle slug={item.slug} html={item.content ?? ""} />
      ) : isDeepDive ? (
        <DeepDiveArticle html={deepDiveHtml} language={language} />
      ) : (
        item.content && <PlainArticle html={item.content} />
      )}
    </div>
  );
}

export default function NewsDetailPage() {
  const { slug } = useParams();
  const item = news.find((candidate) => candidate.slug === slug);
  if (!item || !item.content) return <NotFoundPage />;
  return <Article item={item} brief={parseWeeklyBrief(item.content)} deepDive={parseDeepDive(item.content)} />;
}
