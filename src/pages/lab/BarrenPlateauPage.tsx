import { useLayoutEffect, useMemo, useState } from "react";
import LabNarrative, { BARREN_NARRATIVE, type NarrativeConfig } from "../../components/LabNarrative.tsx";
import LabShell from "../../components/lab/LabShell.tsx";
import { secondaryButton } from "../../components/lab/annealing/PlaybackControls.tsx";
import { useSettledStep } from "../../components/lab/annealing/useAnnealingStep.ts";
import { MAX_QUBITS } from "../../components/lab/barren/plateauPlot.ts";
import { PlateauReadouts, PlateauStage, type PlateauData } from "../../components/lab/barren/PlateauStage.tsx";
import WidthControls from "../../components/lab/barren/WidthControls.tsx";
import { LabSegmented } from "../../components/lab/controls/LabSegmented.tsx";
import { LabSlider } from "../../components/lab/controls/LabSlider.tsx";
import { useStageClockController } from "../../components/lab/stage/useStageClock.ts";
import { gradientDistributions, varianceTrend, type CostScope } from "../../lib/qml/barrenPlateau.ts";

/** One added qubit takes this long; the whole clock is 1 to 12 qubits. */
const STEP_MS = 700;
const WIDTH_STEPS = MAX_QUBITS - 1;
const INITIAL_QUBITS = 6;

// The shell's next step follows labPath; the narrative's own link would point
// back to an earlier tool.
const NARRATIVE: NarrativeConfig = {
  ...BARREN_NARRATIVE,
  mission: BARREN_NARRATIVE.mission && {
    ...BARREN_NARRATIVE.mission,
    conclusion: { ...BARREN_NARRATIVE.mission.conclusion, nextLab: undefined, nextLabHref: undefined },
  },
};

const SCOPE_OPTIONS: { value: CostScope; label: string }[] = [
  { value: "global", label: "Global" },
  { value: "local", label: "Local" },
];

export default function BarrenPlateauPage() {
  const [depth, setDepth] = useState(8);
  const [samples, setSamples] = useState(1000);
  const [scope, setScope] = useState<CostScope>("global");
  const [seed, setSeed] = useState(11);

  const { clock, reducedMotion } = useStageClockController({
    duration: WIDTH_STEPS * STEP_MS,
    stepMs: STEP_MS,
  });
  useLayoutEffect(() => clock.seek((INITIAL_QUBITS - 1) * STEP_MS), [clock]);

  // The figure takes any distributions and trends; replace the small widths
  // here once they can be computed from circuits.
  const data = useMemo<PlateauData>(
    () => ({
      scope,
      depth,
      distributions: gradientDistributions({ maxQubits: MAX_QUBITS, depth, scope, samples, seed }),
      trends: {
        global: varianceTrend({ maxQubits: MAX_QUBITS, depth, scope: "global" }),
        local: varianceTrend({ maxQubits: MAX_QUBITS, depth, scope: "local" }),
      },
    }),
    [scope, depth, samples, seed],
  );

  // Holds still during playback, so the task and the stage text do not race it.
  const settledQubits = useSettledStep(clock, WIDTH_STEPS) + 1;
  const narrativeCtx = {
    qubits: settledQubits,
    depth,
    scope,
    variance: data.trends[scope][settledQubits - 1].variance,
    samples,
  };

  return (
    <LabShell
      slug="barren-plateau"
      modelLabel="A closed-form variance formula with Gaussian samples drawn from it."
      seoDescription="Explore how gradient variance shrinks as variational circuits grow, and why global costs collapse exponentially with width."
      description="Add qubits and the gradients an optimizer relies on crowd onto zero: exponentially with a global cost, more gently with a local one."
      stage={<PlateauStage data={data} clock={clock} settledQubits={settledQubits} />}
      readouts={<PlateauReadouts data={data} clock={clock} />}
      controls={
        <>
          <WidthControls clock={clock} stepMs={STEP_MS} reducedMotion={reducedMotion} />
          <div data-lab-control="scope">
            <LabSegmented label="Cost scope" options={SCOPE_OPTIONS} value={scope} onChange={setScope} />
            <p className="mt-2 text-small text-text-secondary">
              Global measures every qubit at once; local measures a few at a time.
            </p>
          </div>
          <div data-lab-control="depth">
            <LabSlider label="Depth" value={depth} min={1} max={32} onChange={setDepth} />
          </div>
          <LabSlider label="Samples" value={samples} min={200} max={2000} step={100} onChange={setSamples} />
          <div className="flex items-end gap-2">
            <div className="min-w-0 flex-1">
              <label htmlFor="bp-seed" className="mb-2 block font-mono text-mono-label uppercase text-text-secondary">
                Seed
              </label>
              <input
                id="bp-seed"
                type="number"
                value={seed}
                onChange={(event) => setSeed(Number(event.target.value) || 0)}
                className="min-h-11 w-full rounded-md border border-border bg-surface px-3 text-body text-text-primary outline-none transition-colors duration-150 focus:border-accent focus:ring-2 focus:ring-accent/50"
              />
            </div>
            <button type="button" onClick={() => setSeed(seed + 1)} className={secondaryButton}>
              New Seed
            </button>
          </div>
        </>
      }
    >
      <LabNarrative config={NARRATIVE} ctx={narrativeCtx} />
    </LabShell>
  );
}
