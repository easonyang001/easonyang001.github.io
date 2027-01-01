import { Link } from "react-router-dom";
import ListPageLayout from "../../components/ListPageLayout.tsx";
import { researchAreas } from "../../data/research.ts";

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
  const groupedAreas = groupResearchAreas();

  return (
    <ListPageLayout
      title="Research Areas"
      description="Browse the institute's research program by theme, from quantum foundations to applied intelligence."
      path="/research"
      resultCount={researchAreas.length}
      resultCountClassName="font-sans text-[13px] font-medium tracking-[0.08em] text-text-secondary"
      filters={
        <Link
          to="/projects"
          className="relative after:absolute after:inset-x-0 after:-top-3 after:-bottom-4 md:after:hidden inline-block text-small font-medium text-accent transition-colors duration-150 hover:text-accent-hover"
        >
          Applied Projects &rarr;
        </Link>
      }
    >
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
                      <Icon size={20} className="shrink-0 text-accent" />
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
    </ListPageLayout>
  );
}
