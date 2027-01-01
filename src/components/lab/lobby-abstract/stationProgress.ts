import { labPathSlugs, type LabStation } from "../../../data/labPath.ts";
import { nextIncompleteLab, readCompletedLabs, readLabProgress } from "../../../lib/lab/progress.ts";

// Progress along the learning path, shared by the 3D lobby and the path list.
// Must not import three.js: the path list is the way in without WebGL.

export interface PathProgress {
  completed: ReadonlySet<string>;
  /** First unfinished tool on the path; null when all are done. */
  next: string | null;
  /** Any tool has saved progress. */
  started: boolean;
}

export function readPathProgress(): PathProgress {
  const completed = readCompletedLabs(labPathSlugs);
  return {
    completed,
    next: nextIncompleteLab(labPathSlugs, completed),
    started: labPathSlugs.some((slug) => readLabProgress(slug) !== null),
  };
}

export interface StationProgress {
  /** "2 / 3 tools done"; null for a station without tools. */
  label: string | null;
  /** The same for a screen reader: "2 of 3 tools done". */
  spoken: string | null;
  done: boolean;
  /** "Start here" or "Continue" on the station that holds the next tool. */
  cue: string | null;
  /** The station's first unfinished tool, or its first tool once all are done. */
  slug: string | null;
}

export function stationProgress(station: Pick<LabStation, "tools">, path: PathProgress): StationProgress {
  const slugs = station.tools.map((tool) => tool.slug);
  const total = slugs.length;
  if (total === 0) return { label: null, spoken: null, done: false, cue: null, slug: null };
  const count = slugs.filter((slug) => path.completed.has(slug)).length;
  const unit = total === 1 ? "tool" : "tools";
  const isNext = path.next !== null && slugs.includes(path.next);
  return {
    label: `${count} / ${total} ${unit} done`,
    spoken: `${count} of ${total} ${unit} done`,
    done: count === total,
    cue: isNext ? (path.started ? "Continue" : "Start here") : null,
    slug: nextIncompleteLab(slugs, path.completed) ?? slugs[0],
  };
}
