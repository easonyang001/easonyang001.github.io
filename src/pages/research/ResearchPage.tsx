import { Link } from "react-router-dom";
import { useSeo } from "../../lib/seo/useSeo.ts";
import { researchAreas } from "../../data/research.ts";

const topicImages: Partial<Record<string, string>> = {
  "quantum-machine-learning": "/visuals/07-classifier-768.webp",
  "quantum-optimization-annealing": "/visuals/06-annealing-768.webp",
  "hybrid-quantum-classical-computing": "/visuals/09-qubits-768.webp",
  "quantum-communication-networks": "/visuals/12-optics-768.webp",
  "quantum-simulation-chemistry": "/visuals/08-molecule-768.webp",
};

const description = "Browse the institute's research program by theme, from quantum foundations to applied intelligence.";

const GROUP_HEADING_STYLES: Record<string, string> = {
  "Quantum Computing": "!text-white",
  "Quantum Systems": "!text-white",
  "Quantum Science": "!text-white",
};

function groupResearchAreas() {
  const groups = new Map<string | null, typeof researchAreas>();

  researchAreas.forEach((area) => {
    const bucket = groups.get(area.group);
    if (bucket) {
      bucket.push(area);
    } else {
      groups.set(area.group, [area]);
    }
  });

  return Array.from(groups.entries()).map(([group, areas]) => ({ group, areas }));
}

export default function ResearchPage() {
  useSeo({ title: "Research Areas", description, path: "/research" });
  const groupedAreas = groupResearchAreas();

  return (
    <section className="section-container section-container--page">
      <header className="relative isolate mb-10 overflow-hidden rounded-lg bg-violet-100 px-5 py-10 text-slate-950 sm:px-10 md:py-16">
        <img
          src="/visuals/05-wave-768.webp"
          srcSet="/visuals/05-wave-768.webp 768w, /visuals/05-wave-1600.webp 1600w"
          sizes="(min-width: 1200px) 1104px, 100vw"
          alt=""
          className="absolute inset-0 -z-20 h-full w-full object-cover object-right"
        />
        <div aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-r from-violet-50/95 via-violet-50/70 to-transparent" />
        <h1 className="font-display text-[clamp(2.7rem,6vw,5rem)] font-semibold leading-none tracking-tight">Research Areas</h1>
        <p className="mt-4 max-w-md">{description}</p>
        <Link to="/projects" className="mt-5 inline-block text-small font-semibold text-violet-950 underline underline-offset-4">Applied Projects &rarr;</Link>
      </header>
      <p className="mb-4 text-small text-text-secondary">{researchAreas.length} research areas</p>
      <div className="space-y-10 border-t border-border pt-2">
        {groupedAreas.map(({ group, areas }) => (
          <section key={group ?? "ungrouped"} className="space-y-4">
            {group && group !== "Quantum Foundations" && (
              <p
                className={`section-kicker !font-display !text-[clamp(1.65rem,2.3vw,2.5rem)] !font-semibold !leading-none !tracking-[-0.025em] ${
                  GROUP_HEADING_STYLES[group] ?? "text-text-primary"
                }`}
              >
                {group}
              </p>
            )}
            <ul className="divide-y divide-border border-t border-border">
              {areas.map((area) => {
                const Icon = area.icon;
                return (
                  <li key={area.slug}>
                    <Link
                      to={`/research/${area.slug}`}
                      className="flex items-center gap-4 py-6 transition-colors duration-150 hover:text-accent"
                    >
                      {topicImages[area.slug] ? (
                        <img
                          src={topicImages[area.slug]}
                          alt=""
                          width={768}
                          height={432}
                          loading="lazy"
                          className="h-auto w-24 shrink-0 rounded-md sm:w-44"
                        />
                      ) : (
                        <Icon size={20} className="shrink-0 text-accent" />
                      )}
                      <div className="flex-1">
                        <div className="flex flex-wrap items-center gap-3">
                          <h2 className="text-h3 text-text-primary">{area.title}</h2>
                          {area.status !== "active" && (
                            <span className="rounded-md border border-border px-2 py-0.5 font-mono text-mono-label uppercase text-text-secondary">
                              {area.status}
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-small text-text-secondary">{area.description}</p>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </section>
  );
}
