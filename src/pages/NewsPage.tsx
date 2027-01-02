import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useSeo } from "../lib/seo/useSeo.ts";
import { parseWeeklyBrief } from "../lib/news/weeklyBrief.ts";
import EmptyState from "../components/EmptyState.tsx";
import { news } from "../data/news.ts";
import { toPlainText } from "../lib/plainText.ts";
import { dedupeNewsByTitle } from "../lib/news/dedupe.ts";

const listedNews = dedupeNewsByTitle(news);

const MIN_SUMMARY_LENGTH = 20;
const BARE_WEEK_LABEL = /^[^\s]{0,12}\s?[（(]\d{4}-W\d{2}[）)]$/;

function listSummary(summary: string): string | null {
  const text = toPlainText(summary);
  return text.length < MIN_SUMMARY_LENGTH || BARE_WEEK_LABEL.test(text) ? null : text;
}

export default function NewsPage() {
  useSeo({ title: "News", description: "Weekly quantum research briefs, paper discussions and institute news.", path: "/news" });
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const matched = q === "" ? listedNews : listedNews.filter((item) => item.title.toLowerCase().includes(q));
    return [...matched].sort((a, b) => b.date.localeCompare(a.date));
  }, [query]);

  const latest = !query.trim() && filtered.find((item) => item.content && item.slug.startsWith("weekly-quantum-news-"));
  const paired = latest && listedNews.find((item) => item.content && item.slug === latest.slug.replace("weekly-quantum-news-", "weekly-quantum-paper-deep-dive-"));
  const archive = filtered.filter((item) => item !== latest && item !== paired);
  const lead = latest && parseWeeklyBrief(latest.content)?.translations["zh-TW"].questionTitle;

  return (
    <section className="section-container section-container--page !max-w-[1440px]">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-6">
        <h1 className="text-h2 md:text-h2-lg">News</h1>
        <input type="search" aria-label="Search news by title" placeholder="Search by title" value={query}
          onChange={(event) => setQuery(event.target.value)} className="rounded-md border border-border bg-surface px-4 py-2 text-small text-text-primary" />
      </div>
      {latest && (
        <div className="grid gap-8 border-b border-border py-8 md:grid-cols-[3fr_2fr] md:items-center md:py-12">
          <div>
            <time dateTime={latest.date} className="text-small text-text-secondary">{latest.date}</time>
            <h2 className="mt-3 max-w-prose text-h2"><Link to={`/news/${latest.slug}`}>{lead || latest.title}</Link></h2>
            {listSummary(latest.summary) && <p className="mt-4 line-clamp-3 max-w-prose text-body text-text-secondary">{listSummary(latest.summary)}</p>}
            <div className="mt-5 flex flex-wrap gap-x-6 gap-y-3 text-small text-accent">
              <Link to={`/news/${latest.slug}`} className="underline underline-offset-4">Read weekly brief</Link>
              {paired && <Link to={`/news/${paired.slug}`} className="underline underline-offset-4">Journal Club</Link>}
            </div>
          </div>
          <Link to="/digest" className="group relative block overflow-hidden rounded-md">
            <img src="/visuals/11-papers-768.webp" alt="" width={768} height={432} className="aspect-[2/1] w-full object-cover" />
            <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 to-transparent px-5 pb-4 pt-8 text-white group-hover:underline">arXiv Digest &rarr;</span>
          </Link>
        </div>
      )}
      {!latest && <Link to="/digest" className="my-5 inline-block text-small text-accent">arXiv Digest &rarr;</Link>}
      {filtered.length === 0 ? (
        <EmptyState title="No matches" description="Try a different search term." />
      ) : (
        <div className="divide-y divide-border">
          {archive.map((item) => {
            const summary = listSummary(item.summary);
            return (
              <div key={item.slug} className="py-6 md:grid md:grid-cols-[12rem_minmax(0,1fr)] md:gap-x-8">
                <div className="flex flex-wrap items-baseline gap-2 self-start text-small text-text-secondary">
                  <time>
                    {new Date(item.date).toLocaleDateString("en-US", {
                      year: "numeric",
                      month: "long",
                      day: "numeric",
                    })}
                  </time>
                  <span className="inline-flex items-center gap-3 whitespace-nowrap">
                    <span>&middot;</span>
                    <span className="text-accent">{item.category}</span>
                  </span>
                </div>
                <h2 className="mt-1 text-h3 text-text-primary">
                  {item.content ? (
                    <Link to={`/news/${item.slug}`} className="transition-colors hover:text-accent">
                      {item.title}
                    </Link>
                  ) : (
                    item.title
                  )}
                </h2>
                {summary && (
                  <p className="md:col-start-2 mt-2 line-clamp-2 text-small text-text-secondary">{summary}</p>
                )}

              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
