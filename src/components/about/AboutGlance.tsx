import { site } from "../../data/site.ts";
import { researchAreas } from "../../data/research.ts";

const STATS = [
  { label: "Founded", value: String(site.foundedYear) },
  { label: "Research Areas", value: String(researchAreas.length) },
  { label: "Location", value: site.location },
  { label: "Status", value: "Independent & Self-Funded" },
];

export default function AboutGlance() {
  return (
    <section aria-label="At a glance" className="my-8 border-y border-border py-6">
      <div className="grid grid-cols-2 gap-x-5 gap-y-4 md:grid-cols-4">
        {STATS.map((stat) => (
          <div key={stat.label}>
            <p className="text-small font-medium text-text-secondary">{stat.label}</p>
            <p className="mt-1 text-lg font-semibold leading-tight md:text-xl text-text-primary">{stat.value}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
