import { useEffect, useState } from "react";
import { ArrowRight, Check } from "lucide-react";
import { Link } from "react-router-dom";
import { labPath, labPathSlugs, type LabStation } from "../../data/labPath.ts";
import { labTools } from "../../data/labTools.ts";
import { subscribeLabProgress } from "../../lib/lab/progress.ts";
import { readPathProgress, type PathProgress } from "./lobby-abstract/stationProgress.ts";

// The five-station path as plain HTML. This is the complete way into the Lab
// without WebGL, so every station, tool and research link must be reachable
// from here. Do not import three.js, directly or through the lobby.

/** Target for in-page links such as the lobby's "skip to path list". */
export const LAB_PATH_LIST_ID = "lab-path";

const toolArt: Partial<Record<string, string>> = {
  "bloch-sphere": "10-bloch",
  circuit: "29-circuit",
  "system-recovery": "30-ion-trap",
  qubo: "31-qubo",
  annealing: "27-annealing",
  "vqe-h2": "32-hydrogen",
  vqc: "33-classifier",
  "quantum-kernel": "34-kernel",
  "barren-plateau": "35-plateau",
};

function Station({ station, progress }: { station: LabStation; progress: PathProgress }) {
  const { completed, next, started } = progress;
  const doneCount = station.tools.filter((tool) => completed.has(tool.slug)).length;

  return (
    <li className="border-t border-border pt-4">
      <div className="flex items-baseline justify-between font-mono text-small text-text-secondary">
        <span>{station.number}</span>
        {station.tools.length > 0 && (
          <span>
            <span aria-hidden="true">
              {doneCount}/{station.tools.length}
            </span>
            <span className="sr-only">
              {doneCount} of {station.tools.length} completed
            </span>
          </span>
        )}
      </div>
      <h3 className="mt-2 text-h3 text-text-primary">{station.title}</h3>
      <p className="mt-2 text-small text-text-secondary lg:min-h-20">{station.question}</p>

      {station.tools.length > 0 && (
        <ul className="-mx-3 mt-3 space-y-1">
          {station.tools.map(({ slug, role }) => {
            const tool = labTools.find((item) => item.slug === slug);
            if (!tool) return null;
            const isNext = slug === next;
            return (
              <li key={slug}>
                <Link
                  to={`/lab/${slug}`}
                  className={`block rounded-md border px-3 py-3 transition-colors duration-150 hover:border-border-strong hover:bg-surface-raised ${
                    isNext ? "border-accent bg-accent-subtle" : "border-transparent"
                  }`}
                >
                  {isNext && (
                    <span className="mb-1 flex items-center justify-between text-small font-medium text-accent-hover">
                      {started ? "Continue" : "Start here"}
                      <span className="sr-only">: </span>
                      <ArrowRight size={16} aria-hidden="true" />
                    </span>
                  )}
                  {toolArt[slug] && (
                    <img src={`/visuals/${toolArt[slug]}-768.webp`} alt="" width={768} height={432} loading="lazy" className="mb-3 h-auto w-full rounded-md" />
                  )}
                  <span className="flex items-start justify-between gap-2 font-medium text-text-primary">
                    {tool.name}
                    {completed.has(slug) && (
                      <>
                        <Check size={16} className="mt-1 shrink-0 text-accent-hover" aria-hidden="true" />
                        <span className="sr-only"> (completed)</span>
                      </>
                    )}
                  </span>
                  <span className="mt-1 block text-small text-text-secondary">
                    {role === "challenge" && "Challenge. "}
                    {tool.description}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      {station.note && <p className="mt-3 text-small text-text-secondary">{station.note}</p>}

      {station.researchLinks.length > 0 && (
        <div className="mt-3">
          <p className="text-small text-text-secondary">In our research</p>
          <ul>
            {station.researchLinks.map((link) => (
              <li key={link.href}>
                <Link
                  to={link.href}
                  className="flex min-h-11 flex-col items-start justify-center text-small font-medium text-text-primary underline decoration-border-strong underline-offset-4 transition-colors duration-150 hover:text-accent-hover"
                >
                  {link.href === "/solutions" && (
                    <img src="/visuals/28-truck-drone-768.webp" alt="" width={768} height={432} loading="lazy" className="my-2 h-auto w-full max-w-56 rounded-md" />
                  )}
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </li>
  );
}

export default function LabPathList() {
  const [progress, setProgress] = useState(readPathProgress);

  useEffect(() => subscribeLabProgress(() => setProgress(readPathProgress())), []);

  return (
    <section id={LAB_PATH_LIST_ID} tabIndex={-1} aria-labelledby="lab-path-heading" className="scroll-mt-36 outline-none">
      <h2 id="lab-path-heading" className="text-h2 text-text-primary">
        Learning path
      </h2>
      <p className="mt-4 max-w-prose text-body text-text-secondary">
        Five stations in a suggested order. Every tool is open from the start.{" "}
        {progress.completed.size > 0 && `${progress.completed.size} of ${labPathSlugs.length} tools completed.`}
      </p>
      <ol className="mt-8 grid gap-x-6 gap-y-12 lg:mt-12 lg:grid-cols-5">
        {labPath.map((station) => (
          <Station key={station.id} station={station} progress={progress} />
        ))}
      </ol>
    </section>
  );
}
