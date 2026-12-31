import { useMemo, useState } from "react";
import LabNarrative, { ANNEALING_NARRATIVE, type NarrativeConfig } from "../../components/LabNarrative.tsx";
import LabShell from "../../components/lab/LabShell.tsx";
import { EnsembleReadouts, EnsembleStage } from "../../components/lab/annealing/EnsembleStage.tsx";
import PlaybackControls, { secondaryButton } from "../../components/lab/annealing/PlaybackControls.tsx";
import SingleRun from "../../components/lab/annealing/SingleRun.tsx";
import { useSettledStep } from "../../components/lab/annealing/useAnnealingStep.ts";
import { LabSegmented } from "../../components/lab/controls/LabSegmented.tsx";
import { LabSlider } from "../../components/lab/controls/LabSlider.tsx";
import type { StageClock } from "../../components/lab/stage/stageClock.ts";
import { useStageClockController } from "../../components/lab/stage/useStageClock.ts";
import {
  ANNEALING_LANDSCAPES,
  runEnsemble,
  sampleLandscape,
  type AnnealingEnsemble,
  type AnnealingLandscape,
  type EnsembleStart,
} from "../../lib/optimization/annealing.ts";

/** Every run takes this long, however many steps it has. */
const RUN_MS = 9000;

// The shell's next step follows labPath; the narrative's own link would point
// back to the previous tool.
const NARRATIVE: NarrativeConfig = {
  ...ANNEALING_NARRATIVE,
  mission: ANNEALING_NARRATIVE.mission && {
    ...ANNEALING_NARRATIVE.mission,
    conclusion: { ...ANNEALING_NARRATIVE.mission.conclusion, nextLab: undefined, nextLabHref: undefined },
  },
};

const LANDSCAPE_OPTIONS = ANNEALING_LANDSCAPES.map((item) => ({ value: item.slug, label: item.name }));
const START_OPTIONS: { value: EnsembleStart; label: string }[] = [
  { value: "spread", label: "Spread out" },
  { value: "trap", label: "False valley" },
];

interface GuidedTaskProps {
  landscape: AnnealingLandscape;
  ensemble: AnnealingEnsemble;
  clock: StageClock;
  initialTemperature: number;
  coolingRate: number;
  seed: number;
}

/** The mission follows walker 1, and reads its state when playback stops. */
function GuidedTask({ landscape, ensemble, clock, initialTemperature, coolingRate, seed }: GuidedTaskProps) {
  const step = useSettledStep(clock, ensemble.steps);
  const ctx = useMemo(() => {
    const { lead } = ensemble;
    const current = lead[step];
    const energies = sampleLandscape(landscape).map((point) => point.energy);
    const minEnergy = Math.min(...energies);
    const maxEnergy = Math.max(...energies);
    return {
      step,
      temperature: current.temperature,
      acceptedRatio: lead.filter((point) => point.accepted).length / lead.length,
      bestEnergyRatio: (current.bestEnergy - minEnergy) / (maxEnergy - minEnergy),
      accepted: current.accepted,
      currentEnergy: current.energy,
      bestEnergy: current.bestEnergy,
      landscapeSlug: landscape.slug,
      initialTemperature,
      coolingRate,
      seed,
    };
  }, [landscape, ensemble, step, initialTemperature, coolingRate, seed]);
  return <LabNarrative config={NARRATIVE} ctx={ctx} />;
}

export default function AnnealingPage() {
  const [landscapeSlug, setLandscapeSlug] = useState(ANNEALING_LANDSCAPES[0].slug);
  const [start, setStart] = useState<EnsembleStart>("spread");
  const [initialTemperature, setInitialTemperature] = useState(2.5);
  const [coolingRate, setCoolingRate] = useState(0.965);
  const [steps, setSteps] = useState(160);
  const [seed, setSeed] = useState(7);

  const landscape =
    ANNEALING_LANDSCAPES.find((item) => item.slug === landscapeSlug) ?? ANNEALING_LANDSCAPES[0];
  const ensemble = useMemo(
    () => runEnsemble({ landscape, initialTemperature, coolingRate, steps, seed, start }),
    [landscape, initialTemperature, coolingRate, steps, seed, start],
  );
  const { clock, reducedMotion } = useStageClockController({ duration: RUN_MS, stepMs: RUN_MS / steps });

  /** A new setting shows its outcome at once; Run replays how it came about. */
  const change = <T,>(set: (value: T) => void) => (value: T) => {
    set(value);
    clock.finish();
  };

  return (
    <LabShell
      slug="annealing"
      modelLabel="Classical simulated annealing — a conceptual model, not quantum annealing."
      seoDescription="Explore how temperature controls stochastic search in simulated annealing, from exploration to exploitation."
      description="Heat lets 64 independent walkers climb between valleys; cooling makes them settle. The share that ends in the global basin is the success rate of your settings."
      stage={
        <div data-lab-visual="landscape" className="h-full">
          <EnsembleStage landscape={landscape} ensemble={ensemble} clock={clock} />
        </div>
      }
      readouts={<EnsembleReadouts ensemble={ensemble} clock={clock} />}
      controls={
        <>
          <PlaybackControls clock={clock} duration={RUN_MS} steps={steps} reducedMotion={reducedMotion} />
          <div data-lab-control="temperature">
            <LabSlider
              label="Initial T"
              value={initialTemperature}
              min={0.2}
              max={8}
              step={0.05}
              onChange={change(setInitialTemperature)}
              format={(value) => value.toFixed(2)}
            />
            <p className="text-small text-text-secondary">
              The T bar uses the energy scale: a climb that tall is accepted 37% of the time.
            </p>
          </div>
          <div data-lab-control="cooling">
            <LabSlider
              label="Cooling"
              value={coolingRate}
              min={0.9}
              max={0.995}
              step={0.001}
              onChange={change(setCoolingRate)}
              format={(value) => value.toFixed(3)}
            />
          </div>
          <div data-lab-control="steps">
            <LabSlider label="Steps" value={steps} min={40} max={320} onChange={change(setSteps)} />
          </div>
          <div data-lab-control="landscape">
            <LabSegmented
              label="Landscape"
              options={LANDSCAPE_OPTIONS}
              value={landscapeSlug}
              onChange={change(setLandscapeSlug)}
            />
            <p className="mt-2 text-small text-text-secondary">{landscape.description}</p>
          </div>
          <LabSegmented label="Start" options={START_OPTIONS} value={start} onChange={change(setStart)} />
          <div className="flex items-end gap-2">
            <div className="min-w-0 flex-1">
              <label htmlFor="anneal-seed" className="mb-2 block font-mono text-mono-label uppercase text-text-secondary">
                Seed
              </label>
              <input
                id="anneal-seed"
                type="number"
                value={seed}
                onChange={(event) => change(setSeed)(Number(event.target.value) || 0)}
                className="min-h-11 w-full rounded-md border border-border bg-surface px-3 text-body text-text-primary outline-none transition-colors duration-150 focus:border-accent focus:ring-2 focus:ring-accent/50"
              />
            </div>
            <button type="button" onClick={() => change(setSeed)(seed + 1)} className={secondaryButton}>
              New Seed
            </button>
          </div>
        </>
      }
    >
      <SingleRun ensemble={ensemble} clock={clock} />
      <GuidedTask
        landscape={landscape}
        ensemble={ensemble}
        clock={clock}
        initialTemperature={initialTemperature}
        coolingRate={coolingRate}
        seed={seed}
      />
    </LabShell>
  );
}
