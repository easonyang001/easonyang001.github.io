import { useMemo } from "react";
import {
  sampleLandscape,
  type AnnealingEnsemble,
  type AnnealingLandscape,
} from "../../../lib/optimization/annealing.ts";
import { labPalette } from "../../../lib/viz/labPalette.ts";
import { Readout } from "../controls/Readout.tsx";
import LabStage from "../stage/LabStage.tsx";
import type { StageClock } from "../stage/stageClock.ts";
import { createEnsemblePainter, ensemblePlotLayout, positionToX } from "./ensemblePlot.ts";
import { useAnnealingStep, useSettledStep } from "./useAnnealingStep.ts";

interface EnsembleProps {
  ensemble: AnnealingEnsemble;
  clock: StageClock;
}

const percent = (count: number, total: number) => `${Math.round((count / total) * 100)}%`;

/** The counts sit in the key, so the result stays in view with the figure. */
function Legend({ ensemble, clock }: EnsembleProps) {
  const inside = ensemble.basinCounts[useAnnealingStep(clock, ensemble.steps)];
  const count = "inline-block w-[2ch] text-right font-mono tabular-nums text-text-primary";
  return (
    <ul className="absolute left-3 right-3 top-3 flex flex-wrap gap-x-4 gap-y-1 text-[12px] leading-4 text-text-secondary">
      <li className="flex items-center gap-1.5">
        <svg width="10" height="10"><circle cx="5" cy="5" r="4.5" fill={labPalette.categoryA} /></svg>
        Global basin <span className={count}>{inside}</span>
      </li>
      <li className="flex items-center gap-1.5">
        <svg width="10" height="10"><path d="M5 0 10 9H0Z" fill={labPalette.categoryB} /></svg>
        Elsewhere <span className={count}>{ensemble.walkers - inside}</span>
      </li>
      <li className="flex items-center gap-1.5">
        <svg width="12" height="12"><circle cx="6" cy="6" r="5" fill="none" stroke={labPalette.target} strokeWidth="1.5" /></svg>
        Walker 1
      </li>
    </ul>
  );
}

const plotLabel = "absolute whitespace-nowrap font-mono text-[11px] leading-4 text-text-secondary";

/** The signature figure: every walker on the landscape, and where they pile up. */
export function EnsembleStage({ landscape, ensemble, clock }: EnsembleProps & { landscape: AnnealingLandscape }) {
  const { basin, basinCounts, lead, steps, walkers } = ensemble;
  const step = useSettledStep(clock, steps);
  const draw = useMemo(
    () =>
      createEnsemblePainter(
        ensemble,
        Float64Array.from(sampleLandscape(landscape), (point) => point.energy),
        Float64Array.from(lead, (point) => point.temperature),
        clock,
      ),
    [ensemble, landscape, lead, clock],
  );

  return (
    <LabStage
      label="Energy landscape with 64 annealing walkers"
      description={`${landscape.name}, step ${step} of ${steps}, temperature ${lead[step].temperature.toFixed(3)}. ${basinCounts[step]} of ${walkers} walkers are in the basin of the global minimum at position ${basin.minimumX}.`}
      draw={draw}
      clock={clock}
      className="h-full"
    >
      {({ width, height }) => {
        const plot = ensemblePlotLayout(width, height);
        const axisTop = plot.histogramBottom + 8;
        return (
          <div aria-hidden="true">
            <Legend ensemble={ensemble} clock={clock} />
            <span className={plotLabel} style={{ left: 11, top: plot.bottom + 4 }}>T</span>
            <span className={plotLabel} style={{ left: plot.left, top: plot.histogramTop - 12 }}>Walkers per position</span>
            <span className={plotLabel} style={{ left: plot.left, top: axisTop }}>0</span>
            <span className={`${plotLabel} -translate-x-1/2`} style={{ left: positionToX(basin.minimumX, plot), top: axisTop }}>
              Global minimum
            </span>
            <span className={`${plotLabel} -translate-x-full`} style={{ left: plot.right, top: axisTop }}>100</span>
          </div>
        );
      }}
    </LabStage>
  );
}

/** Population numbers under the stage. The stage announces them, so these stay silent. */
export function EnsembleReadouts({ ensemble, clock }: EnsembleProps) {
  const { basinCounts, lead, meanEnergies, steps, walkers } = ensemble;
  const step = useAnnealingStep(clock, steps);
  const count = basinCounts[step];
  const { temperature } = lead[step];
  return (
    <>
      <Readout
        live={false}
        label="In basin"
        value={percent(count, walkers)}
        valueText={`${percent(count, walkers)}, ${count} of ${walkers} walkers in the global basin`}
      />
      <Readout live={false} label="Mean E" value={meanEnergies[step].toFixed(3)} valueText={`mean energy ${meanEnergies[step].toFixed(3)}`} />
      <Readout live={false} label="T" value={temperature.toFixed(3)} valueText={`temperature ${temperature.toFixed(3)}`} />
      <Readout live={false} label="Step" value={String(step)} unit={`/ ${steps}`} valueText={`${step} of ${steps}`} />
    </>
  );
}
