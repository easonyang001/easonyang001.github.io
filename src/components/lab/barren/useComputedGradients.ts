import { useEffect, useState } from "react";
import { computeGradients, type ComputedGradients } from "../../../lib/qml/barrenPlateau.ts";

/** Longest stretch of work before the main thread gets a turn. */
const SLICE_MS = 10;

export interface GradientRun {
  depth: number;
  samples: number;
  seed: number;
  /** Undefined until the first run finishes. */
  computed?: ComputedGradients;
}

/**
 * Simulates the small circuits in short slices. Returns the last finished run
 * together with its settings, so a figure never mixes two runs; changing a
 * setting drops the unfinished run.
 */
export function useComputedGradients(depth: number, samples: number, seed: number): GradientRun {
  const [finished, setFinished] = useState<GradientRun | null>(null);

  useEffect(() => {
    const run = computeGradients({ depth, samples, seed });
    let timer = 0;
    const work = () => {
      const end = performance.now() + SLICE_MS;
      do {
        const step = run.next();
        if (step.done) {
          setFinished({ depth, samples, seed, computed: step.value });
          return;
        }
      } while (performance.now() < end);
      timer = window.setTimeout(work);
    };
    timer = window.setTimeout(work);
    return () => window.clearTimeout(timer);
  }, [depth, samples, seed]);

  return finished ?? { depth, samples, seed };
}
