import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import { getLabNeighbors, getLabStation, labPath } from "../../data/labPath.ts";

const textLink =
  "inline-flex min-h-11 min-w-11 items-center text-small font-medium text-accent-hover transition-colors duration-150 hover:text-text-primary";

/** Closes a tool page: the next tool, related research, and the model's limits. */
export default function LabNextStep({ slug }: { slug: string }) {
  const station = getLabStation(slug);
  const { previous, next } = getLabNeighbors(slug);
  const nextStation = next && getLabStation(next.slug);
  // After the last tool the path ends at a station that has no tool of its own.
  const finalStation = station && !next ? labPath[labPath.length - 1] : null;
  const researchLinks = (finalStation ?? station)?.researchLinks ?? [];

  return (
    <section aria-labelledby="lab-next-step" className="mt-12 border-t border-border pt-8">
      <div className="grid gap-8 md:grid-cols-2 md:gap-12">
        <div>
          <h2 id="lab-next-step" className="font-mono text-mono-label uppercase text-text-secondary">
            Next step
          </h2>
          {next ? (
            <>
              <Link
                to={`/lab/${next.slug}`}
                className="mt-2 inline-flex min-h-11 items-center gap-2 text-h3 text-text-primary transition-colors duration-150 hover:text-accent-hover"
              >
                {next.name}
                <ArrowRight size={18} aria-hidden="true" className="shrink-0 text-accent" />
              </Link>
              <p className="text-small text-text-secondary">
                {nextStation && nextStation !== station && `Station ${nextStation.number}, ${nextStation.title}. `}
                {next.description}
              </p>
            </>
          ) : (
            <p className="mt-2 text-body text-text-secondary">
              {finalStation
                ? `Station ${finalStation.number}, ${finalStation.title}. ${finalStation.question}`
                : "Choose another experiment from the Lab."}
            </p>
          )}
          <div className="mt-4 flex flex-wrap gap-x-6">
            {previous && (
              <Link to={`/lab/${previous.slug}`} className={textLink}>
                Previous: {previous.name}
              </Link>
            )}
            <Link to="/lab" className={textLink}>
              All stations
            </Link>
          </div>
        </div>

        {(researchLinks.length > 0 || station?.note) && (
          <div className="space-y-6">
            {researchLinks.length > 0 && (
              <div>
                <p className="font-mono text-mono-label uppercase text-text-secondary">Related work</p>
                <ul className="mt-2">
                  {researchLinks.map((link) => (
                    <li key={link.href}>
                      <Link to={link.href} className={textLink}>
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {station?.note && (
              <div>
                <p className="font-mono text-mono-label uppercase text-text-secondary">Model limits</p>
                <p className="mt-2 text-small text-text-secondary">{station.note}</p>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
