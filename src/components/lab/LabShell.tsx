import type { ReactNode } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import { getLabNeighbors, getLabStation } from "../../data/labPath.ts";
import { labTools } from "../../data/labTools.ts";
import { useSeo } from "../../lib/seo/useSeo.ts";
import LabNextStep from "./LabNextStep.tsx";

export interface LabShellProps {
  /** Slug in labTools.ts; gives the title, station, canonical path, and next step. */
  slug: string;
  /** What kind of computation this is, e.g. "Classical simulated annealing". Sits right under the title. */
  modelLabel?: string;
  /** One or two sentences under the title. Defaults to the tool's description. */
  description?: string;
  /** Meta description, when it should differ from the visible one. */
  seoDescription?: string;
  /** The main figure. The shell sets its height: use `<LabStage className="h-full">`. */
  stage: ReactNode;
  /** `<Readout>` items, laid out as a row under the stage. */
  readouts?: ReactNode;
  /** Instrument panel content. */
  controls: ReactNode;
  /** Secondary figures and the guided task, below the bench at full width. */
  children?: ReactNode;
}

const navLink =
  "inline-flex min-h-11 items-center gap-2 text-small text-text-secondary transition-colors duration-150 hover:text-text-primary";

// LabNarrative is shared with pages that are not on the shell yet, so its
// touch sizes are raised from here. Its mission bar wraps no figure in this
// layout, so there is nothing for it to stick over.
const taskStyles =
  "max-md:[&_a]:min-h-11 max-md:[&_a]:items-center max-md:[&_button]:min-h-11 max-md:[&_button]:min-w-11 max-md:[&_summary]:min-h-11 max-md:[&_summary]:py-3 [&_[aria-label='Mission_progress']]:static";

/** Shared page frame for 2D Lab tools: header, stage, instruments, task, next step. */
export default function LabShell({
  slug,
  modelLabel,
  description,
  seoDescription,
  stage,
  readouts,
  controls,
  children,
}: LabShellProps) {
  const tool = labTools.find((item) => item.slug === slug);
  const station = getLabStation(slug);
  const { previous, next } = getLabNeighbors(slug);
  const title = tool?.name ?? slug;
  const intro = description ?? tool?.description;
  useSeo({ title, description: seoDescription ?? intro, path: `/lab/${slug}` });

  return (
    <div className="section-container section-container--page">
      <header className="flex items-start justify-between gap-12">
        <div className="max-w-prose">
          {station && (
            <p className="font-mono text-mono-label uppercase text-text-secondary">
              {station.number} / {station.title}
            </p>
          )}
          <h1 className="mt-2 text-h2 text-text-primary">{title}</h1>
          {modelLabel && <p className="mt-2 text-small text-text-primary">{modelLabel}</p>}
          {intro && <p className="mt-2 text-small text-text-secondary">{intro}</p>}
        </div>
        {/* Phones get the same links from LabNextStep, so the stage stays high. */}
        {(previous || next) && (
          <nav aria-label="Lab path" className="hidden shrink-0 flex-col items-end lg:flex">
            {previous && (
              <Link to={`/lab/${previous.slug}`} aria-label={`Previous: ${previous.name}`} className={navLink}>
                <ArrowLeft size={15} aria-hidden="true" />
                {previous.name}
              </Link>
            )}
            {next && (
              <Link to={`/lab/${next.slug}`} aria-label={`Next: ${next.name}`} className={navLink}>
                {next.name}
                <ArrowRight size={15} aria-hidden="true" />
              </Link>
            )}
          </nav>
        )}
      </header>

      <div className="mt-6 flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,1fr)_320px] lg:grid-rows-[auto_1fr]">
        {/* On phones tall enough for both, the figure stays under the scrolled
            navbar (105px) while the controls scroll. The padding hides them
            in the gap between the two. */}
        <div className="z-10 -mt-2 bg-background pt-2 max-md:[@media(min-height:700px)]:sticky max-md:[@media(min-height:700px)]:top-[105px]">
          <div className="relative h-[280px] md:h-[62vh] md:min-h-[320px]">
            {stage}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 hidden rounded-lg bg-lab-grid bg-[length:48px_48px] opacity-0 motion-safe:block motion-safe:animate-lab-power-on"
            />
          </div>
        </div>

        {readouts && (
          <div className="grid grid-cols-2 gap-x-6 border-y border-border py-2 motion-safe:animate-lab-readout-in md:grid-cols-4">
            {readouts}
          </div>
        )}

        <div
          role="group"
          aria-label="Controls"
          className="space-y-4 rounded-lg border border-panel-border bg-panel-bg p-6 lg:col-start-2 lg:row-span-2 lg:row-start-1 max-md:[&_:is(input,button)]:scroll-mt-[425px]"
        >
          {controls}
        </div>
      </div>

      {children && <div className={`mt-12 ${taskStyles}`}>{children}</div>}

      <LabNextStep slug={slug} />
    </div>
  );
}
