import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import WeeklyBriefLayout, { type BriefSection } from "../components/news/WeeklyBriefLayout.tsx";
import { Segmented, SegmentedButton } from "../components/Segmented.tsx";
import { news } from "../data/news.ts";
import { toPlainText } from "../lib/plainText.ts";
import { sanitizeRichText } from "../lib/sanitize.ts";
import { useSeo } from "../lib/seo/useSeo.ts";
import { labelBriefItems, PREPRINT_LABEL, splitAtHeadings } from "../lib/news/briefItems.ts";
import { readDeepDivePapers } from "../lib/news/deepDivePapers.ts";
import { leadRepeatsBody } from "../lib/news/leadRepeatsBody.ts";
import { renderMath } from "../lib/news/renderMath.ts";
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

const SECTION_LABELS: Record<WeeklyBriefLanguage, Record<WeeklyBriefSectionKey, string>> = {
  "zh-TW": { weeklyNews: "本週新聞", selectedPapers: "精選論文", literatureDeepDive: "論文文獻精讀" },
  en: { weeklyNews: "Weekly News", selectedPapers: "Selected Papers", literatureDeepDive: "Literature Deep Dive" },
  fr: {
    weeklyNews: "Actualités de la semaine",
    selectedPapers: "Articles sélectionnés",
    literatureDeepDive: "Analyse approfondie",
  },
};

const SECTION_KEYS: WeeklyBriefSectionKey[] = ["weeklyNews", "selectedPapers", "literatureDeepDive"];

// URL anchors, the same in every language.
const SECTION_IDS: Record<WeeklyBriefSectionKey, string> = {
  weeklyNews: "weekly-news",
  selectedPapers: "selected-papers",
  literatureDeepDive: "deep-dive",
};

// Not part of WeeklyBriefSectionKey/SECTION_KEYS: conceptOfTheWeek is
// optional (added after brief-format articles were already published, see
// docs/architecture/news-automation.md Phase 4), so it's rendered as its
// own conditional section below rather than folded into the SECTION_KEYS map,
// which assumes every key is always present.
const CONCEPT_OF_THE_WEEK_LABEL: Record<WeeklyBriefLanguage, string> = {
  "zh-TW": "本週概念",
  en: "Concept of the Week",
  fr: "Concept de la semaine",
};

const RICH_TEXT_CLASS =
  "max-w-prose text-body leading-relaxed text-text-secondary [&_a]:text-accent [&_a]:underline [&_a]:underline-offset-2 [&_blockquote]:border-l-2 [&_blockquote]:border-accent [&_blockquote]:pl-4 [&_h2]:mt-8 [&_h2]:text-h3 [&_h2]:text-text-primary [&_h3]:mt-7 [&_h3]:text-h4 [&_h3]:text-text-primary [&_h4]:mt-6 [&_h4]:font-medium [&_h4]:text-text-primary [&_li+li]:mt-2 [&_ol]:list-decimal [&_ol]:space-y-2 [&_ol]:pl-6 [&_p+p]:mt-4 [&_table]:my-4 [&_table]:block [&_table]:max-w-full [&_table]:overflow-x-auto [&_td]:border [&_td]:border-border [&_td]:px-3 [&_td]:py-2 [&_td]:align-top [&_th]:border [&_th]:border-border [&_th]:px-3 [&_th]:py-2 [&_th]:text-left [&_th]:align-top [&_th]:font-medium [&_th]:text-text-primary [&_thead]:text-text-primary [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-6";

// The only place article HTML reaches the DOM: sanitized first, then formulas
// are rendered on the result (KaTeX loads only if there are any). React resets
// the element's HTML when `html` changes, so rendering again is always safe.
// `briefLanguage` marks the HTML as items of a weekly brief in that language.
function RichText({
  html,
  briefLanguage,
  as: Tag = "div",
  className = `mt-5 ${RICH_TEXT_CLASS}`,
}: {
  html: string;
  briefLanguage?: WeeklyBriefLanguage;
  as?: "div" | "span";
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const safeHtml = useMemo(() => {
    const sanitized = sanitizeRichText(html);
    return briefLanguage ? labelBriefItems(sanitized, briefLanguage) : sanitized;
  }, [html, briefLanguage]);

  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const controller = new AbortController();
    // data-math is what scripts/prerender.mjs waits for before capturing.
    const settle = (state: "done" | "none" | "error") => {
      if (!controller.signal.aborted) root.dataset.math = state;
    };
    root.dataset.math = "pending";
    renderMath(root, controller.signal).then(
      () => settle(root.querySelector(".katex") ? "done" : "none"),
      // If KaTeX fails to load, the article stays readable with its TeX source.
      () => settle("error"),
    );
    return () => controller.abort();
  }, [safeHtml]);

  return <Tag ref={ref} className={className} dangerouslySetInnerHTML={{ __html: safeHtml }} />;
}

// Non-brief articles start their own headings at h3; an sr-only h2 keeps the
// outline from skipping a level (h1 -> h3) when the body has no h2 of its own.
function PlainArticle({ html }: { html: string }) {
  return (
    <article className="py-10">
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

// Deep dives are published in Chinese only. Each paper is laid out as a handout
// page: title and source, then the fields its text names, and nothing else.
function DeepDiveArticle({ html }: { html: string }) {
  const papers = useMemo(() => readDeepDivePapers(sanitizeRichText(html)), [html]);
  if (!papers) return <PlainArticle html={html} />;
  return (
    <article lang="zh-TW">
      {papers.map((paper, index) => (
        <section
          key={index}
          aria-labelledby={`paper-${index + 1}`}
          className="border-b border-border py-10 last:border-b-0 md:py-12"
        >
          <h2 id={`paper-${index + 1}`} className="max-w-prose text-h3 text-text-primary md:text-h2">
            <RichText as="span" html={paper.titleHtml} className="" />
          </h2>
          {paper.source && (
            <p className="mt-3 flex flex-wrap items-center gap-x-3 text-small font-medium text-text-secondary">
              {paper.source.isPreprint && <span>{PREPRINT_LABEL["zh-TW"]}</span>}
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
                  className="border-t border-border py-4 md:grid md:grid-cols-[200px_minmax(0,1fr)] md:py-6"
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
    </article>
  );
}

function Article({ item, brief }: { item: NewsItem; brief: WeeklyBriefDocument | null }) {
  const [language, setLanguage] = useState<WeeklyBriefLanguage>("zh-TW");
  const translation = brief?.translations[language];
  const title = translation?.title ?? item.title;
  const summary = toPlainText(translation?.summary ?? item.summary);
  const isWeekly = brief !== null || item.slug.startsWith("weekly-quantum-news-");
  const isDeepDive = item.slug.startsWith(DEEP_DIVE_SLUG_PREFIX);
  const showLead = !leadRepeatsBody(summary, translation?.sections.weeklyNews ?? item.content ?? "");

  useSeo({ title, description: summary, path: `/news/${item.slug}` });

  return (
    <div className="section-container section-container--page">
      <div className="flex items-center justify-between gap-4">
        <Link
          to="/news"
          aria-label="Back to news"
          className="relative inline-flex items-center gap-2 text-small font-medium text-text-secondary transition-colors hover:text-text-primary after:absolute after:inset-x-0 after:-top-3 after:-bottom-4 md:after:hidden"
        >
          <ArrowLeft aria-hidden="true" size={17} />
          News
        </Link>
        {brief && (
          <div role="group" aria-label="Article language">
            <Segmented>
              {LANGUAGE_OPTIONS.map((option) => (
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
        <div className="flex flex-wrap items-center gap-3 font-mono text-mono-label uppercase text-text-secondary">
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
      </header>

      {brief ? (
        <BriefArticle slug={item.slug} brief={brief} language={language} />
      ) : isWeekly ? (
        <EarlyBriefArticle slug={item.slug} html={item.content ?? ""} />
      ) : isDeepDive ? (
        <DeepDiveArticle html={item.content ?? ""} />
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
  return <Article item={item} brief={parseWeeklyBrief(item.content)} />;
}
