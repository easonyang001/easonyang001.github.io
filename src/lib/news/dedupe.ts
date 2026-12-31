export interface DedupableNewsItem {
  slug: string;
  date: string;
  title: string;
}

function normalizeTitle(title: string): string {
  return title.normalize("NFKC").replace(/\s+/g, " ").trim().toLowerCase();
}

function isNewer(a: DedupableNewsItem, b: DedupableNewsItem): boolean {
  if (a.date !== b.date) return a.date > b.date;
  return a.slug > b.slug;
}

/**
 * Collapse entries whose normalized titles match, keeping the newest by date
 * (ties broken by the later slug). Order of the kept items follows the input.
 * Only for list views: every original slug stays routable on its own.
 */
export function dedupeNewsByTitle<T extends DedupableNewsItem>(items: readonly T[]): T[] {
  const kept = new Map<string, T>();
  for (const item of items) {
    const key = normalizeTitle(item.title);
    const current = kept.get(key);
    if (!current || isNewer(item, current)) kept.set(key, item);
  }
  const winners = new Set(kept.values());
  return items.filter((item) => winners.has(item));
}
