import { Link, useParams } from "react-router-dom";
import DetailPageLayout from "../../components/DetailPageLayout.tsx";
import NotFoundPage from "../NotFoundPage.tsx";
import { researchAreas } from "../../data/research.ts";
import { labTools } from "../../data/labTools.ts";

export default function ResearchDetailPage() {
  const { slug } = useParams();
  const area = researchAreas.find((a) => a.slug === slug);

  if (!area) return <NotFoundPage />;

  const Icon = area.icon;
  const relatedTools = (area.relatedLabTools ?? [])
    .map((toolSlug) => labTools.find((t) => t.slug === toolSlug))
    .filter((t): t is NonNullable<typeof t> => t !== undefined);

  const meta = [
    { label: "Status", value: area.status },
    ...(relatedTools.length > 0
      ? [{ label: "Lab Tools", value: relatedTools.map((t) => t.name).join(", ") }]
      : []),
  ];

  return (
    <DetailPageLayout title={area.title} description={area.description} path={`/research/${area.slug}`} meta={meta}>
      <Icon size={28} className="text-accent" />
      <p className="mt-6 text-body-lg text-text-secondary">{area.description}</p>

      {area.slug === "hybrid-quantum-classical-computing" && (
        <figure className="mt-6">
          <img src="/visuals/01-cryostat-1600.webp" alt="Cooling stages of a superconducting quantum computer." width={1600} height={900} className="h-auto w-full rounded-md" />
          <figcaption className="mt-2 text-small text-text-secondary">Cryostat illustration for superconducting quantum hardware</figcaption>
        </figure>
      )}
      {area.slug === "quantum-machine-learning" && (
        <figure className="mt-6">
          <a href="/visuals/16-method-torque.webp">
            <img src="/visuals/16-method-torque.webp" alt="TORQUE diagram showing a five-qubit circuit generating low-rank updates, followed by GRU-only inference for satellite telemetry." width={1672} height={941} className="h-auto w-full rounded-md" />
          </a>
          <figcaption className="mt-2 text-small text-text-secondary">TORQUE method illustration for satellite telemetry anomaly detection</figcaption>
        </figure>
      )}

      {relatedTools.length > 0 && (
        <div className="mt-8 flex flex-wrap gap-3">
          {relatedTools.map((tool) => (
            <Link
              key={tool.slug}
              to={`/lab/${tool.slug}`}
              className="inline-flex min-h-11 items-center rounded-md border border-border px-4 py-2 md:min-h-0 text-small font-medium text-text-secondary transition-colors duration-150 hover:border-border-strong hover:text-text-primary"
            >
              {tool.name} &rarr;
            </Link>
          ))}
        </div>
      )}
    </DetailPageLayout>
  );
}
