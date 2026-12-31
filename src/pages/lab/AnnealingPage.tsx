import { useMemo, useState } from "react";
import LabNarrative, { ANNEALING_NARRATIVE, type NarrativeConfig } from "../../components/LabNarrative.tsx";
import LabShell from "../../components/lab/LabShell.tsx";
import { LabSegmented } from "../../components/lab/controls/LabSegmented.tsx";
import { LabSlider } from "../../components/lab/controls/LabSlider.tsx";
import { Readout } from "../../components/lab/controls/Readout.tsx";
import LabStage from "../../components/lab/stage/LabStage.tsx";
import {
  ANNEALING_LANDSCAPES,
  runAnnealing,
  sampleLandscape,
} from "../../lib/optimization/annealing.ts";

const PAD = 36;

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

/** `fraction` runs from 0 at the left edge of the plot to 1 at the right. */
function scaleX(fraction: number, width: number): number {
  return PAD + fraction * (width - PAD * 2);
}

function scaleY(value: number, min: number, max: number, height: number): number {
  if (max === min) return height / 2;
  return height - PAD - ((value - min) / (max - min)) * (height - PAD * 2);
}

function pathFromPoints(points: { x: number; y: number }[]): string {
  return points.map((point, index) => `${index === 0 ? "M" : "L"} ${point.x} ${point.y}`).join(" ");
}

export default function AnnealingPage() {
  const [landscapeSlug, setLandscapeSlug] = useState(ANNEALING_LANDSCAPES[0].slug);
  const [initialTemperature, setInitialTemperature] = useState(2.5);
  const [coolingRate, setCoolingRate] = useState(0.965);
  const [steps, setSteps] = useState(160);
  const [seed, setSeed] = useState(7);
  const [cursor, setCursor] = useState(160);

  const landscape =
    ANNEALING_LANDSCAPES.find((item) => item.slug === landscapeSlug) ?? ANNEALING_LANDSCAPES[0];
  const landscapePoints = useMemo(() => sampleLandscape(landscape), [landscape]);
  const trace = useMemo(
    () => runAnnealing({ landscape, initialTemperature, coolingRate, steps, seed }),
    [landscape, initialTemperature, coolingRate, steps, seed]
  );
  const clampedCursor = Math.min(cursor, trace.length - 1);
  const current = trace[clampedCursor];

  const allEnergyValues = [...landscapePoints.map((point) => point.energy), ...trace.map((point) => point.energy)];
  const minEnergy = Math.min(...allEnergyValues);
  const maxEnergy = Math.max(...allEnergyValues);
  const acceptedCount = trace.filter((point) => point.accepted).length;
  const acceptedRatio = trace.length > 0 ? acceptedCount / trace.length : 0;
  const currentTemperature = initialTemperature * Math.pow(coolingRate, clampedCursor);
  const bestEnergyRatio =
    maxEnergy > minEnergy ? (current.bestEnergy - minEnergy) / (maxEnergy - minEnergy) : 0;
  const narrativeCtx = {
    step: clampedCursor,
    temperature: currentTemperature,
    acceptedRatio,
    bestEnergyRatio,
    accepted: current.accepted,
    currentEnergy: current.energy,
    bestEnergy: current.bestEnergy,
    landscapeSlug,
    initialTemperature,
    coolingRate,
    seed,
  };

  const resetRun = () => {
    setSeed((value) => value + 1);
    setCursor(steps);
  };

  return (
    <LabShell
      slug="annealing"
      seoDescription="Explore how temperature controls stochastic search in simulated annealing, from exploration to exploitation."
      description="Explore how temperature controls stochastic search. Accepted uphill moves help the solver escape local minima early, while cooling gradually turns exploration into exploitation."
      stage={
        <div data-lab-visual="landscape" className="h-full">
          <LabStage
            label="Energy landscape"
            description={`${landscape.name}. Step ${clampedCursor} of ${steps}: position ${current.x}, energy ${current.energy.toFixed(3)}. Best energy ${current.bestEnergy.toFixed(3)} at position ${current.bestX}.`}
            className="h-full"
          >
            {({ width, height }) => {
              const toPoint = (x: number, energy: number) => ({
                x: scaleX(x / 100, width),
                y: scaleY(energy, minEnergy, maxEnergy, height),
              });
              const currentPoint = toPoint(current.x, current.energy);
              const bestPoint = toPoint(current.bestX, current.bestEnergy);
              return (
                <svg width={width} height={height} aria-hidden="true" className="block">
                  <path
                    d={pathFromPoints(landscapePoints.map((point) => toPoint(point.x, point.energy)))}
                    fill="none"
                    stroke="#64748B"
                    strokeWidth="2"
                  />
                  <path
                    d={pathFromPoints(trace.slice(0, clampedCursor + 1).map((point) => toPoint(point.x, point.energy)))}
                    fill="none"
                    stroke="#D946EF"
                    strokeWidth="2.5"
                    strokeLinejoin="round"
                  />
                  <circle cx={currentPoint.x} cy={currentPoint.y} r="7" fill="#8B5CF6" stroke="#F8FAFC" strokeWidth="1.5" />
                  <circle cx={bestPoint.x} cy={bestPoint.y} r="5" fill="#FCFDBF" />
                </svg>
              );
            }}
          </LabStage>
        </div>
      }
      // The stage already announces the state, so these stay silent.
      readouts={
        <>
          <Readout live={false} label="Current X" value={String(current.x)} />
          <Readout live={false} label="Energy" value={current.energy.toFixed(3)} />
          <Readout live={false} label="Best X" value={String(current.bestX)} />
          <Readout live={false} label="Best E" value={current.bestEnergy.toFixed(3)} valueText={`energy ${current.bestEnergy.toFixed(3)}`} />
          <Readout live={false} label="T" value={current.temperature.toFixed(3)} valueText={`temperature ${current.temperature.toFixed(3)}`} />
          <Readout live={false} label="Delta E" value={current.deltaEnergy.toFixed(3)} />
          <Readout live={false} label="P(accept)" value={current.acceptanceProbability.toFixed(3)} />
          <Readout live={false} label="Move" value={current.accepted ? "Accepted" : "Rejected"} />
        </>
      }
      controls={
        <>
          <div data-lab-control="landscape">
            <LabSegmented
              label="Landscape"
              options={LANDSCAPE_OPTIONS}
              value={landscapeSlug}
              onChange={(slug) => {
                setLandscapeSlug(slug);
                setCursor(steps);
              }}
            />
            <p className="mt-2 text-small text-text-secondary">{landscape.description}</p>
          </div>
          <div data-lab-control="temperature">
            <LabSlider
              label="Initial T"
              value={initialTemperature}
              min={0.2}
              max={8}
              step={0.05}
              onChange={setInitialTemperature}
              format={(value) => value.toFixed(2)}
            />
          </div>
          <div data-lab-control="cooling">
            <LabSlider
              label="Cooling"
              value={coolingRate}
              min={0.9}
              max={0.995}
              step={0.001}
              onChange={setCoolingRate}
              format={(value) => value.toFixed(3)}
            />
          </div>
          <div data-lab-control="steps">
            <LabSlider
              label="Steps"
              value={steps}
              min={40}
              max={320}
              onChange={(next) => {
                setSteps(next);
                setCursor(next);
              }}
            />
          </div>
          <div data-lab-control="trace">
            <LabSlider
              label="Trace"
              value={clampedCursor}
              min={0}
              max={steps}
              onChange={setCursor}
              format={(value) => `${value} / ${steps}`}
              valueText={(value) => `Step ${value} of ${steps}`}
            />
          </div>
          <div className="flex items-end gap-4">
            <div className="min-w-0 flex-1">
              <label htmlFor="anneal-seed" className="mb-2 block font-mono text-mono-label uppercase text-text-secondary">
                Seed
              </label>
              <input
                id="anneal-seed"
                type="number"
                value={seed}
                onChange={(event) => setSeed(Number(event.target.value) || 0)}
                className="min-h-11 w-full rounded-md border border-border bg-surface px-3 text-body text-text-primary outline-none transition-colors duration-150 focus:border-accent focus:ring-2 focus:ring-accent/50"
              />
            </div>
            <button
              type="button"
              onClick={resetRun}
              className="min-h-11 shrink-0 rounded-md bg-accent-strong px-4 text-small font-medium text-text-primary transition-colors duration-150 hover:bg-accent-strong/85"
            >
              New Seed
            </button>
          </div>
          <Readout live={false} label="Accepted" value={`${acceptedCount} / ${trace.length}`} />
        </>
      }
    >
      <div data-lab-visual="best-trace" className="mb-12">
        <p className="mb-4 font-mono text-mono-label uppercase text-text-secondary">Best Energy Trace</p>
        <LabStage
          label="Best energy trace"
          description={`Best energy found so far, plotted against annealing step. It ends at ${trace[trace.length - 1].bestEnergy.toFixed(3)} after ${steps} steps.`}
          className="h-[200px] md:h-[240px]"
        >
          {({ width, height }) => (
            <svg width={width} height={height} aria-hidden="true" className="block">
              <path
                d={pathFromPoints(
                  trace.map((point) => ({
                    x: scaleX(point.step / steps, width),
                    y: scaleY(point.bestEnergy, minEnergy, maxEnergy, height),
                  }))
                )}
                fill="none"
                stroke="#8B5CF6"
                strokeWidth="2.5"
              />
              <line x1={PAD} y1={height - PAD} x2={width - PAD} y2={height - PAD} stroke="#1E293B" />
              <line x1={PAD} y1={PAD} x2={PAD} y2={height - PAD} stroke="#1E293B" />
            </svg>
          )}
        </LabStage>
      </div>
      <LabNarrative config={NARRATIVE} ctx={narrativeCtx} />
    </LabShell>
  );
}
