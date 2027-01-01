import type { AnnealingEnsemble } from "../../../lib/optimization/annealing.ts";
import { labPalette } from "../../../lib/viz/labPalette.ts";
import { Readout } from "../controls/Readout.tsx";
import LabStage from "../stage/LabStage.tsx";
import type { StageClock } from "../stage/stageClock.ts";
import { useAnnealingStep } from "./useAnnealingStep.ts";

interface SingleRunProps {
  ensemble: AnnealingEnsemble;
  clock: StageClock;
}

const PAD = 24;

function LeadReadouts({ ensemble, clock }: SingleRunProps) {
  const point = ensemble.lead[useAnnealingStep(clock, ensemble.steps)];
  return (
    <div className="grid grid-cols-2 gap-x-6 border-y border-border py-2 md:grid-cols-4">
      <Readout live={false} label="X" value={String(point.x)} valueText={`position ${point.x}`} />
      <Readout live={false} label="Energy" value={point.energy.toFixed(3)} />
      <Readout live={false} label="Best X" value={String(point.bestX)} />
      <Readout live={false} label="Best E" value={point.bestEnergy.toFixed(3)} valueText={`energy ${point.bestEnergy.toFixed(3)}`} />
      <Readout live={false} label="Proposal" value={point.candidateEnergy.toFixed(3)} valueText={`proposed energy ${point.candidateEnergy.toFixed(3)}`} />
      <Readout live={false} label="Delta E" value={point.deltaEnergy.toFixed(3)} />
      <Readout live={false} label="P(accept)" value={point.acceptanceProbability.toFixed(3)} />
      <Readout live={false} label="Move" value={point.accepted ? "Accepted" : "Rejected"} />
    </div>
  );
}

function Playhead({ ensemble, clock, width, height }: SingleRunProps & { width: number; height: number }) {
  const step = useAnnealingStep(clock, ensemble.steps);
  const x = PAD + (step / ensemble.steps) * (width - PAD * 2);
  return <line x1={x} y1={PAD} x2={x} y2={height - PAD} stroke={labPalette.target} strokeOpacity="0.5" />;
}

/** One walker step by step, against the average of all of them. */
export default function SingleRun({ ensemble, clock }: SingleRunProps) {
  const { lead, meanEnergies, steps } = ensemble;
  const bests = lead.map((point) => point.bestEnergy);
  const lowest = Math.min(ensemble.basin.minimumEnergy, ...meanEnergies);
  const highest = Math.max(...bests, ...meanEnergies);

  return (
    <section data-lab-visual="best-trace" aria-labelledby="single-run-title" className="mb-12">
      <h2 id="single-run-title" className="text-h3 text-text-primary">Walker 1, step by step</h2>
      <p className="mb-4 mt-2 max-w-prose text-small text-text-secondary">
        The ringed walker runs on the seed you set. One run either finds the global basin or it
        does not; only the population shows how often these settings work.
      </p>
      <LeadReadouts ensemble={ensemble} clock={clock} />
      <ul aria-hidden="true" className="mb-2 mt-6 flex flex-wrap gap-x-6 gap-y-1 text-small text-text-secondary">
        <li className="flex items-center gap-2">
          <svg width="20" height="4"><path d="M0 2H20" stroke={labPalette.categoryA} strokeWidth="2.5" /></svg>
          Best energy, walker 1
        </li>
        <li className="flex items-center gap-2">
          <svg width="20" height="4"><path d="M0 2H20" stroke={labPalette.rejected} strokeWidth="1.5" strokeDasharray="5 3" /></svg>
          Mean energy, 64 walkers
        </li>
      </ul>
      <LabStage
        label="Energy by step"
        description={`Over ${steps} steps the best energy of walker 1 falls from ${bests[0].toFixed(3)} to ${bests[steps].toFixed(3)}. The mean energy of all walkers goes from ${meanEnergies[0].toFixed(3)} to ${meanEnergies[steps].toFixed(3)}.`}
        className="h-[200px] md:h-[240px]"
      >
        {({ width, height }) => {
          const path = (values: ArrayLike<number>) =>
            Array.from(values, (value, step) => {
              const x = PAD + (step / steps) * (width - PAD * 2);
              const y = height - PAD - ((value - lowest) / (highest - lowest || 1)) * (height - PAD * 2);
              return `${step === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
            }).join("");
          return (
            <svg width={width} height={height} aria-hidden="true" className="block">
              <path d={`M${PAD} ${PAD}V${height - PAD}H${width - PAD}`} fill="none" stroke={labPalette.rejected} strokeOpacity="0.4" />
              <path d={path(meanEnergies)} fill="none" stroke={labPalette.rejected} strokeWidth="1.5" strokeDasharray="5 3" />
              <path d={path(bests)} fill="none" stroke={labPalette.categoryA} strokeWidth="2.5" />
              <Playhead ensemble={ensemble} clock={clock} width={width} height={height} />
            </svg>
          );
        }}
      </LabStage>
    </section>
  );
}
