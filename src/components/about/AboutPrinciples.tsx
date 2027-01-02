import { Link } from "react-router-dom";
import { researchAreas } from "../../data/research.ts";

const researchGroups = [...new Set(researchAreas.map((area) => area.group))].map((group) => ({
  title: group ?? "AI & operations research",
  areas: researchAreas.filter((area) => area.group === group),
}));

const WHY_MRAMA = [
  { title: "Independent", description: "Not bound to a single university department or funding cycle." },
  { title: "Practical", description: "Research is judged by whether it solves a real problem." },
  { title: "Engineering-driven", description: "Ideas are built and tested, not left as theory alone." },
  { title: "Open", description: "Methods and code are published so results can be checked and reused." },
];

const CORE_VALUES = [
  "Scientific Integrity",
  "Curiosity",
  "Engineering Excellence",
  "Open Collaboration",
  "Reproducible Research",
];

export default function AboutPrinciples() {
  return (
    <section id="principles" className="section-container border-t border-border scroll-mt-24">
      <h2 className="text-h2 text-text-primary">What we work on</h2>
      <div className="mt-8 divide-y divide-border border-b border-border border-t-2 border-t-accent/70">
        {researchGroups.map(({ title, areas }) => (
          <section key={title} className="grid gap-y-3 py-5 md:grid-cols-[minmax(10rem,1fr)_3fr] md:gap-x-8 md:py-6">
            <h3 className="text-body font-semibold text-accent-hover">{title}</h3>
            <ul className="divide-y divide-border">
              {areas.map((area) => (
                <li key={area.slug} className="py-3 first:pt-0 last:pb-0">
                  <Link
                    to={`/research/${area.slug}`}
                    className="group grid gap-y-1.5 rounded-sm focus-visible:outline-accent lg:grid-cols-[2fr_3fr] lg:gap-x-6"
                  >
                    <h4 className="text-h3 leading-tight text-text-primary underline decoration-border-strong underline-offset-4 group-hover:decoration-accent">{area.title}</h4>
                    <p className="max-w-prose text-small leading-relaxed text-text-secondary">{area.description}</p>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      <div className="mt-16 grid grid-cols-1 gap-12 border-t border-border pt-12 lg:grid-cols-2">
        <div>
          <p className="section-kicker">Why Mrama</p>
          <div className="mt-6 space-y-6">
            {WHY_MRAMA.map((item) => (
              <div key={item.title}>
                <h3 className="text-h3 text-text-primary">{item.title}</h3>
                <p className="mt-1 text-small text-text-secondary">{item.description}</p>
              </div>
            ))}
          </div>
        </div>

        <div>
          <p className="section-kicker">Core Values</p>
          <ul className="mt-6 space-y-3">
            {CORE_VALUES.map((value) => (
              <li key={value} className="flex gap-3 text-body text-text-secondary">
                <span className="text-accent">•</span>
                {value}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
