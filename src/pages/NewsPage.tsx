import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import ListPageLayout from "../components/ListPageLayout.tsx";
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
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const matched = q === "" ? listedNews : listedNews.filter((item) => item.title.toLowerCase().includes(q));
    return [...matched].sort((a, b) => b.date.localeCompare(a.date));
  }, [query]);

  return (
    <ListPageLayout
      title="News"
      description="Announcements, research updates, and project milestones from Mrama Institute."
      path="/news"
      resultCount={filtered.length}
      filters={
        <div className="space-y-6">
          <div>
            <label className="mb-2 block font-mono text-mono-label uppercase text-text-secondary">
              Search
            </label>
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by title"
              className="w-full rounded-md border border-border bg-surface px-4 py-2 text-small text-text-primary outline-none transition-colors duration-150 focus:border-accent focus:ring-2 focus:ring-accent/50"
            />
          </div>
          <Link
            to="/digest"
            className="relative after:absolute after:inset-x-0 after:-top-3 after:-bottom-4 md:after:hidden inline-block text-small font-medium text-accent transition-colors duration-150 hover:text-accent-hover"
          >
            arXiv Digest &rarr;
          </Link>
        </div>
      }
    >
      {filtered.length === 0 ? (
        <EmptyState title="No matches" description="Try a different search term." />
      ) : (
        <div className="border-l border-border pl-8">
          {filtered.map((item) => {
            const summary = listSummary(item.summary);
            return (
              <div key={item.slug} className="mb-8 last:mb-0">
                <div className="flex flex-wrap items-center gap-3 font-mono text-mono-label uppercase text-text-secondary">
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
                  <p className="mt-2 line-clamp-3 text-small text-text-secondary">{summary}</p>
                )}
                {item.content && (
                  <Link
                    to={`/news/${item.slug}`}
                    className="relative after:absolute after:inset-x-0 after:-top-3 after:-bottom-4 md:after:hidden mt-3 inline-block text-small font-medium text-accent transition-colors hover:text-accent-hover"
                  >
                    Read article &rarr;
                  </Link>
                )}
              </div>
            );
          })}
        </div>
      )}
    </ListPageLayout>
  );
}
