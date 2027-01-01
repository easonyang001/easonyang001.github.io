import type { ReactNode } from "react";
import { analyticEnergyAndGradient, CHEMICAL_ACCURACY_HARTREE, wrapAngle } from "../../lib/chemistry/vqe.ts";
import { useAnnealingStep } from "../lab/annealing/useAnnealingStep.ts";
import { Readout } from "../lab/controls/Readout.tsx";
import LabStage from "../lab/stage/LabStage.tsx";
import type { StageClock } from "../lab/stage/stageClock.ts";
import EnergyThetaChart from "./EnergyThetaChart.tsx";
import GapScale from "./GapScale.tsx";
import MoleculeFigure from "./MoleculeFigure.tsx";
import PesChart, { type VqeResultPoint } from "./PesChart.tsx";
import type { PlotBox, VqeRun } from "./vqePlot.ts";

const GAP_HEIGHT = 54;

interface VqeProps {
  run: VqeRun;
  clock: StageClock;
}

interface VqeStageProps extends VqeProps {
  results: readonly VqeResultPoint[];
  onBondLengthChange: (bondLength: number) => void;
  /** Optimizer step that holds still during playback. */
  settledStep: number;
}

// The guided task outlines the inner element; it needs it in normal flow.
function Panel({ box, visual, children }: { box: PlotBox; visual: string; children: ReactNode }) {
  return (
    <div className="absolute" style={box}>
      <div data-lab-visual={visual} className="h-full">{children}</div>
    </div>
  );
}

/** The signature figure: pull the molecule apart, then let the ball find the energy. */
export function VqeStage({ run, clock, results, onBondLengthChange, settledStep }: VqeStageProps) {
  const { hamiltonian, exactEnergy, trace } = run;
  const { bondLength } = hamiltonian;
  const theta = trace[Math.min(settledStep, trace.length - 1)];
  const { energy } = analyticEnergyAndGradient(hamiltonian, theta);
  const gap = energy - exactEnergy;

  return (
    <LabStage
      label="Hydrogen molecule and VQE energy landscape"
      description={`Calibrated model. Bond length ${bondLength.toFixed(2)} angstrom, theta ${wrapAngle(theta).toFixed(2)} radians: energy ${energy.toFixed(4)} hartree, ${(gap * 1000).toFixed(2)} millihartree above exact, ${gap < CHEMICAL_ACCURACY_HARTREE ? "within" : "outside"} chemical accuracy.`}
      clock={clock}
      className="h-full"
    >
      {({ width, height }) => {
        // Same breakpoint as VqeBondFigure, which shows the energy curve on phones.
        const wide = window.matchMedia("(min-width: 768px)").matches;
        const pad = wide ? 16 : 8;
        const column = wide ? width / 2 : width;
        const moleculeHeight = wide ? 84 : 70;
        const plotTop = pad + moleculeHeight + (wide ? 16 : 4);
        const thetaTop = wide ? pad : plotTop;
        const thetaHeight = height - pad - GAP_HEIGHT - (wide ? 12 : 0) - thetaTop;
        const thetaLeft = wide ? column : 0;
        const pesHeight = height - pad - plotTop;
        return (
          <>
            <Panel box={{ left: 0, top: pad, width: column, height: moleculeHeight }} visual="molecule-geometry">
              <MoleculeFigure bondLength={bondLength} onChange={onBondLengthChange} width={column} height={moleculeHeight} />
            </Panel>
            {wide && (
              <Panel box={{ left: 0, top: plotTop, width: column, height: pesHeight }} visual="pes">
                <PesChart run={run} results={results} clock={clock} width={column} height={pesHeight} />
              </Panel>
            )}
            <Panel box={{ left: thetaLeft, top: thetaTop, width: column, height: thetaHeight }} visual="energy-theta">
              <EnergyThetaChart run={run} clock={clock} width={column} height={thetaHeight} />
            </Panel>
            <div className="absolute" style={{ left: thetaLeft, bottom: pad }}>
              <GapScale run={run} clock={clock} width={column} />
            </div>
          </>
        );
      }}
    </LabStage>
  );
}

/** The energy curve on its own, for phones, where the stage has no room for it. */
export function VqeBondFigure({ run, clock, results }: VqeProps & { results: readonly VqeResultPoint[] }) {
  return (
    <div className="mb-12 md:hidden" data-lab-visual="pes">
      <LabStage
        label="Energy by bond length"
        description="Exact ground energy of the calibrated model against bond length, with its minimum near 0.74 angstrom. Dots mark finished optimizations."
        className="h-[240px]"
      >
        {({ width, height }) => (
          <div className="pt-2">
            <PesChart run={run} results={results} clock={clock} width={width} height={height - 16} />
          </div>
        )}
      </LabStage>
    </div>
  );
}

/** Numbers under the stage. The stage announces them, so these stay silent. */
export function VqeReadouts({ run, clock }: VqeProps) {
  const { hamiltonian, exactEnergy, trace } = run;
  const step = useAnnealingStep(clock, trace.length - 1);
  const { energy } = analyticEnergyAndGradient(hamiltonian, trace[step]);
  const gap = energy - exactEnergy;
  return (
    <>
      <Readout live={false} label="Energy" value={energy.toFixed(4)} unit="Ha" />
      <Readout live={false} label="Exact" value={exactEnergy.toFixed(4)} unit="Ha" />
      <Readout live={false} label="Gap" value={(gap * 1000).toFixed(gap < 0.1 ? 3 : 1)} unit="mHa" />
      <Readout live={false} label="Chemical accuracy" value={gap < CHEMICAL_ACCURACY_HARTREE ? "Reached" : "Not yet"} />
    </>
  );
}
