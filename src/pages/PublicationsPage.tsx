import { useMemo, useState } from "react";
import { ArrowUpRight, FileText, Link2, Code2, Quote } from "lucide-react";
import { useSeo } from "../lib/seo/useSeo.ts";
import EmptyState from "../components/EmptyState.tsx";
import { publications } from "../data/publications.ts";
import { sanitizeRichText } from "../lib/sanitize.ts";
import { safeLinkHref } from "../lib/safeLink.ts";

const featuredPapers = [
  { slug: "none", title: "Satellite telemetry", image: "15-satellite" },
  { slug: "hybrid-reverse-annealing-truck-drone-delivery-qubo", title: "Truck-drone delivery", image: "19-delivery" },
  { slug: "aqc2026", title: "AED placement", image: "17-taipei" },
];

const methodFigures: Partial<Record<string, { src: string; alt: string }>> = {
  "hybrid-reverse-annealing-truck-drone-delivery-qubo": {
    src: "/visuals/20-method-truck-drone.webp",
    alt: "Illustration of a truck route and drone flight connecting at launch and recovery points.",
  },
  aqc2026: {
    src: "/visuals/18-method-aed.webp",
    alt: "Illustration of how the QUBO model compares candidate AED locations across Taipei.",
  },
};

type PublicationDirectorySection = {
  title: "Publication" | "Preprint";
  statuses: Array<"Published" | "Accepted" | "Under Review" | "Preprint">;
};

const PUBLICATION_DIRECTORY_SECTIONS: PublicationDirectorySection[] = [
  { title: "Publication", statuses: ["Published", "Accepted", "Under Review"] },
  { title: "Preprint", statuses: ["Preprint"] },
];

function FilterSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: string[];
}) {
  return (
    <div>
      <label className="mb-2 block font-mono text-mono-label uppercase text-text-secondary">{label}</label>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-md border border-border bg-surface px-4 py-2 text-small text-text-primary outline-none transition-colors duration-150 focus:border-accent focus:ring-2 focus:ring-accent/50"
      >
        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    </div>
  );
}

export default function PublicationsPage() {
  useSeo({ title: "Publications", description: "Papers and preprints from Mrama Institute.", path: "/publications" });
  const [query, setQuery] = useState("");
  const [area, setArea] = useState("All");
  const [type, setType] = useState("All");
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);

  const areas = useMemo(() => ["All", ...new Set(publications.flatMap((p) => p.researchAreas))], []);
  const types = useMemo(() => ["All", ...new Set(publications.map((p) => p.type))], []);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return publications.filter(
      (pub) =>
        (q === "" || pub.title.toLowerCase().includes(q)) &&
        (area === "All" || pub.researchAreas.includes(area)) &&
        (type === "All" || pub.type === type)
    );
  }, [query, area, type]);

  const groupedBySection = useMemo(() => {
    const groups = new Map<PublicationDirectorySection["title"], typeof publications>();
    for (const section of PUBLICATION_DIRECTORY_SECTIONS) {
      groups.set(section.title, []);
    }

    for (const pub of filtered) {
      const section =
        pub.status === "Preprint" ? "Preprint" : "Publication";
      const existing = groups.get(section) ?? [];
      existing.push(pub);
      groups.set(section, existing);
    }

    return PUBLICATION_DIRECTORY_SECTIONS.map((section) => {
      const pubs = (groups.get(section.title) ?? []).slice().sort((a, b) => b.year - a.year);
      const byYear = new Map<number, typeof publications>();
      for (const pub of pubs) {
        const existing = byYear.get(pub.year) ?? [];
        existing.push(pub);
        byYear.set(pub.year, existing);
      }
      return {
        ...section,
        years: [...byYear.entries()].sort((a, b) => b[0] - a[0]),
      };
    });
  }, [filtered]);

  const sectionCounts = useMemo(
    () =>
      PUBLICATION_DIRECTORY_SECTIONS.map((section) => ({
        ...section,
        count: filtered.filter((pub) =>
          section.title === "Preprint" ? pub.status === "Preprint" : pub.status !== "Preprint"
        ).length,
      })),
    [filtered]
  );

  const handleCopyBibtex = async (bibtex: string | null, slug: string) => {
    if (!bibtex) return;
    try {
      await navigator.clipboard.writeText(bibtex);
      setCopiedSlug(slug);
      setTimeout(() => setCopiedSlug(null), 1500);
    } catch {
      // Clipboard unavailable; silently ignore.
    }
  };

  return (
    <section className="section-container section-container--page">
      <h1 className="mb-6 font-display text-[clamp(2.8rem,6vw,5rem)] font-semibold leading-none tracking-tight text-text-primary">Publications</h1>
      <nav aria-label="Featured papers" className="mb-10 grid grid-cols-2 gap-2 md:grid-cols-[1.4fr_1fr_1fr] md:gap-3">
        {featuredPapers.filter((paper) => publications.some((pub) => pub.slug === paper.slug)).map((paper) => (
          <a
            key={paper.slug}
            href={`#paper-${paper.slug}`}
            onClick={() => { setQuery(""); setArea("All"); setType("All"); }}
            className="group relative isolate flex min-h-36 items-end overflow-hidden rounded-md bg-surface p-3 first:col-span-2 first:min-h-48 focus-visible:outline-accent sm:p-5 md:min-h-72 md:first:col-span-1"
          >
            <img
              src={`/visuals/${paper.image}-768.webp`}
              srcSet={`/visuals/${paper.image}-768.webp 768w, /visuals/${paper.image}-1600.webp 1600w`}
              sizes="(min-width: 768px) 40vw, 100vw"
              alt=""
              className="absolute inset-0 -z-20 h-full w-full object-cover motion-safe:transition-transform motion-safe:duration-500 motion-safe:group-hover:scale-105"
            />
            <span aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-t from-black/90 via-black/10 to-transparent" />
            <span className="flex w-full items-end justify-between gap-1 text-base font-semibold leading-tight text-white md:text-xl">
              {paper.title}<ArrowUpRight size={18} aria-hidden="true" className="shrink-0" />
            </span>
          </a>
        ))}
      </nav>
      <div className="grid gap-4 border-y border-border py-5 sm:grid-cols-3">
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
          <FilterSelect label="Research Area" value={area} onChange={setArea} options={areas} />
          <FilterSelect label="Type" value={type} onChange={setType} options={types} />
      </div>
      <p className="mt-5 text-small text-text-secondary" aria-live="polite">{filtered.length} {filtered.length === 1 ? "result" : "results"}</p>
      <nav aria-label="Publication sections" className="mb-6 flex flex-wrap gap-4">
        {sectionCounts.map((section) => (
          <a key={section.title} href={`#${section.title.toLowerCase()}`} className="py-2 text-small font-medium text-accent hover:underline">
            {section.title} ({section.count})
          </a>
        ))}
      </nav>

      {groupedBySection.every((section) => section.years.length === 0) ? (
        <EmptyState title="No matches" description="Try adjusting your search or filters." />
      ) : (
        <div className="space-y-14">
          {groupedBySection.map((section) => (
            <section key={section.title} id={section.title.toLowerCase()} className="space-y-8 scroll-mt-24">
              <div className="flex items-end justify-between gap-4 border-b border-border pb-3">
                <div>
                  <p className="font-mono text-mono-label uppercase text-text-secondary">{section.title}</p>
                  <h2 className="mt-3 text-h2 text-text-primary">
                    {section.title === "Publication" ? "Published work" : "Working papers"}
                  </h2>
                </div>
                <span className="font-mono text-mono-label uppercase text-text-secondary">
                  {section.years.reduce((count, [, pubs]) => count + pubs.length, 0)} items
                </span>
              </div>

              {section.years.length === 0 ? (
                <EmptyState
                  title={`No ${section.title.toLowerCase()}s`}
                  description="Try adjusting your search or filters."
                />
              ) : (
                <div className="space-y-6">
                  {section.years.map(([year, pubs]) => (
                    <div key={`${section.title}-${year}`} className="rounded-lg border border-border bg-surface/40 p-5">
                      <div className="flex items-center justify-between gap-4">
                        <p className="font-mono text-mono-label uppercase tracking-[0.22em] text-accent">{year}</p>
                        <span className="font-mono text-mono-label uppercase text-text-secondary">
                          {pubs.length} {pubs.length === 1 ? "item" : "items"}
                        </span>
                      </div>
                      <div className="mt-5 space-y-5 border-l border-border pl-6">
                        {pubs.map((pub) => (
                          <div key={pub.slug} id={`paper-${pub.slug}`} className="relative scroll-mt-40">
                            <div className="absolute -left-[1.85rem] top-4 h-0.5 w-4 bg-border" />
                            <div className="surface-card p-5 sm:p-8">
                              <div className="flex flex-wrap items-center gap-3 font-mono text-mono-label uppercase text-text-secondary">
                                {[pub.venue, pub.type, pub.status]
                                  .filter(
                                    (part, i, parts): part is NonNullable<typeof part> =>
                                      !!part && parts.findIndex((p) => p?.toLowerCase() === part.toLowerCase()) === i
                                  )
                                  .join(" · ")}
                              </div>

                              <h3 className="mt-3 text-h3 text-text-primary">{pub.title}</h3>
                              {pub.authors.length > 0 && (
                                <p data-authors className="mt-2 text-small text-text-secondary">
                                  {pub.authors.join(", ")}
                                </p>
                              )}
                              <details className="clear-both pt-3">
                                <summary className="w-fit cursor-pointer py-1 text-small font-medium text-accent">
                                  {methodFigures[pub.slug] ? "Abstract & method figure" : "Abstract"}
                                </summary>
                                {methodFigures[pub.slug] && (
                                  <a href={methodFigures[pub.slug]?.src} className="my-3 block">
                                    <img
                                      src={methodFigures[pub.slug]?.src}
                                      alt={methodFigures[pub.slug]?.alt}
                                      width={1672}
                                      height={941}
                                      loading="lazy"
                                      className="h-auto w-full rounded-md"
                                    />
                                  </a>
                                )}
                                <div
                                  className="mt-3 max-w-prose text-small text-text-secondary [&_a]:text-accent [&_a]:underline [&_ol]:list-decimal [&_ol]:pl-5 [&_p+p]:mt-3 [&_ul]:list-disc [&_ul]:pl-5"
                                  dangerouslySetInnerHTML={{ __html: sanitizeRichText(pub.abstract) }}
                                />
                              </details>

                              <div className="mt-5 flex flex-wrap gap-x-5 gap-y-8 md:gap-y-5">
                                {safeLinkHref(pub.pdfUrl) && (
                                  <a
                                    href={safeLinkHref(pub.pdfUrl) ?? undefined}
                                    className="relative after:absolute after:inset-x-0 after:-top-3 after:-bottom-4 md:after:hidden inline-flex items-center gap-1.5 text-small font-medium text-text-secondary transition-colors duration-150 hover:text-accent"
                                  >
                                    <FileText size={14} /> PDF
                                  </a>
                                )}
                                {safeLinkHref(pub.doiUrl) && (
                                  <a
                                    href={safeLinkHref(pub.doiUrl) ?? undefined}
                                    className="relative after:absolute after:inset-x-0 after:-top-3 after:-bottom-4 md:after:hidden inline-flex items-center gap-1.5 text-small font-medium text-text-secondary transition-colors duration-150 hover:text-accent"
                                  >
                                    <Link2 size={14} /> DOI
                                  </a>
                                )}
                                {safeLinkHref(pub.codeUrl) && (
                                  <a
                                    href={safeLinkHref(pub.codeUrl) ?? undefined}
                                    className="relative after:absolute after:inset-x-0 after:-top-3 after:-bottom-4 md:after:hidden inline-flex items-center gap-1.5 text-small font-medium text-text-secondary transition-colors duration-150 hover:text-accent"
                                  >
                                    <Code2 size={14} /> Code
                                  </a>
                                )}
                                {pub.bibtex?.trim() && (
                                  <button
                                    onClick={() => handleCopyBibtex(pub.bibtex, pub.slug)}
                                    className="relative after:absolute after:inset-x-0 after:-top-3 after:-bottom-4 md:after:hidden inline-flex items-center gap-1.5 text-small font-medium text-text-secondary transition-colors duration-150 hover:text-accent"
                                  >
                                    <Quote size={14} />
                                    {copiedSlug === pub.slug ? "Copied!" : "BibTeX"}
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          ))}
        </div>
      )}
    </section>
  );
}
