import { useEffect, useState, type ReactNode } from "react";
import { ArrowRight, ChevronDown } from "lucide-react";
import { Link } from "react-router-dom";
import { weekRangeFromSlug } from "../../lib/news/briefItems.ts";
import type { WeeklyBriefLanguage } from "../../lib/news/weeklyBrief.ts";

export interface BriefSection {
  /** Anchor in the URL: keep it stable, people share it. */
  id: string;
  label: string;
  body: ReactNode;
}

const TEXT: Record<WeeklyBriefLanguage, { contents: string; count: (n: number) => string; past: string }> = {
  "zh-TW": { contents: "本期目錄", count: (n) => `${n} 個章節`, past: "歷史期數" },
  en: { contents: "In this issue", count: (n) => `${n} ${n === 1 ? "section" : "sections"}`, past: "Past issues" },
  fr: { contents: "Dans ce numéro", count: (n) => `${n} ${n === 1 ? "section" : "sections"}`, past: "Numéros précédents" },
};

const sectionNumber = (index: number) => String(index + 1).padStart(2, "0");

/** The last section whose top has passed under the navbar. */
function useActiveSection(ids: string): string {
  const [active, setActive] = useState("");
  useEffect(() => {
    const elements = ids.split(" ").flatMap((id) => document.getElementById(id) ?? []);
    const update = () => {
      // A short last section cannot scroll up to the navbar.
      const atEnd = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
      const passed = atEnd ? elements : elements.filter((element) => element.getBoundingClientRect().top <= 200);
      setActive((passed[passed.length - 1] ?? elements[0])?.id ?? "");
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [ids]);
  return active;
}

function Contents({ sections, language }: { sections: BriefSection[]; language: WeeklyBriefLanguage }) {
  const active = useActiveSection(sections.map((section) => section.id).join(" "));
  return (
    <>
      <ol>
        {sections.map((section, index) => (
          <li key={section.id}>
            <a
              href={`#${section.id}`}
              aria-current={active === section.id ? "true" : undefined}
              className="flex min-h-11 items-center gap-4 text-small font-medium text-text-secondary transition-colors duration-150 hover:text-text-primary aria-[current]:text-accent-hover"
            >
              <span className="tabular-nums">{sectionNumber(index)}</span>
              {section.label}
            </a>
          </li>
        ))}
      </ol>
      <Link
        to="/news"
        className="mt-4 inline-flex min-h-11 items-center gap-2 text-small font-medium text-accent-hover transition-colors duration-150 hover:text-text-primary"
      >
        {TEXT[language].past}
        <ArrowRight aria-hidden="true" size={16} />
      </Link>
    </>
  );
}

export default function WeeklyBriefLayout({
  slug,
  language,
  intro,
  sections,
}: {
  slug: string;
  language: WeeklyBriefLanguage;
  intro?: ReactNode;
  sections: BriefSection[];
}) {
  const text = TEXT[language];
  const week = weekRangeFromSlug(slug);
  const day = new Intl.DateTimeFormat(language, { month: "long", day: "numeric", timeZone: "UTC" });
  const range = week && `${day.format(week.start)} – ${day.format(week.end)}`;

  // The browser looks for the anchor before this page has rendered.
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (id) document.getElementById(id)?.scrollIntoView();
  }, []);

  return (
    <div lang={language} className="lg:grid lg:grid-cols-[minmax(12rem,1fr)_minmax(0,4fr)]">
      <aside className="hidden py-10 pr-6 lg:block">
        <nav aria-label={text.contents} className="sticky top-40">
          {range && <p className="mb-4 text-small tabular-nums text-text-secondary">{range}</p>}
          <Contents sections={sections} language={language} />
        </nav>
      </aside>

      <details className="group border-b border-border lg:hidden">
        <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 text-small font-medium text-text-primary [&::-webkit-details-marker]:hidden">
          {text.contents}
          <span className="ml-auto text-text-secondary">{text.count(sections.length)}</span>
          <ChevronDown
            aria-hidden="true"
            size={16}
            className="text-text-secondary transition-transform duration-150 group-open:rotate-180"
          />
        </summary>
        <nav aria-label={text.contents} className="pb-4">
          {range && <p className="mb-2 text-small tabular-nums text-text-secondary">{range}</p>}
          <Contents sections={sections} language={language} />
        </nav>
      </details>

      <article className="min-w-0 max-w-[88ch] lg:border-l lg:border-border lg:pl-12">
        {intro && <div className="border-b border-border pb-10 pt-5">{intro}</div>}
        {sections.map((section) => (
          <section
            key={section.id}
            id={section.id}
            aria-labelledby={`${section.id}-heading`}
            className="scroll-mt-32 border-b border-border py-10 last:border-b-0 md:scroll-mt-36"
          >
            <h2 id={`${section.id}-heading`} className="text-h2 text-text-primary">
              {section.label}
            </h2>
            {section.body}
          </section>
        ))}
      </article>
    </div>
  );
}
