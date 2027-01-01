import { useEffect, useLayoutEffect, useMemo, useState } from "react";
import LabNarrative, { VQE_NARRATIVE, type NarrativeConfig } from "../../components/LabNarrative.tsx";
import type { VqeResultPoint } from "../../components/chemistry/PesChart.tsx";
import VqeControls from "../../components/chemistry/VqeControls.tsx";
import { VqeBondFigure, VqeReadouts, VqeStage } from "../../components/chemistry/VqeStage.tsx";
import type { VqeRun } from "../../components/chemistry/vqePlot.ts";
import LabShell from "../../components/lab/LabShell.tsx";
import { useSettledStep } from "../../components/lab/annealing/useAnnealingStep.ts";
import { useStageClockController } from "../../components/lab/stage/useStageClock.ts";
import { exactDiagonalize } from "../../lib/chemistry/exact.ts";
import { h2Hamiltonian, H2_EQUILIBRIUM_BOND_LENGTH_ANGSTROM } from "../../lib/chemistry/h2data.ts";
import { analyticEnergyAndGradient, traceVQE, wrapAngle } from "../../lib/chemistry/vqe.ts";

/** The equilibrium length on the 0.01 angstrom grid of the controls. */
const INITIAL_BOND_LENGTH = Math.round(H2_EQUILIBRIUM_BOND_LENGTH_ANGSTROM * 100) / 100;
const INITIAL_THETA = 0.1;
/** Pace of one optimizer step; long descents are sped up to fit MAX_RUN_MS. */
const STEP_MS = 90;
const MAX_RUN_MS = 6000;

// The shell's next step follows labPath, and the scope text here matches how
// the coefficients are really made: formulas, not a table.
const NARRATIVE: NarrativeConfig = {
  ...VQE_NARRATIVE,
  mission: VQE_NARRATIVE.mission && {
    ...VQE_NARRATIVE.mission,
    conclusion: { ...VQE_NARRATIVE.mission.conclusion, nextLab: undefined, nextLabHref: undefined },
  },
  modelScope:
    "A calibrated educational H2 model: two qubits, a one-parameter ansatz, and noiseless optimization. Its coefficients come from simple formulas, not from STO-3G integrals, so it is not an ab initio chemistry result.",
  researchNotes: [
    "Exact means exact diagonalization within the |01>, |10> block, the only states this ansatz reaches. At most bond lengths the toy matrix has a lower |00> level outside that block, which is left out of the comparison.",
    "The optimizer follows the analytic gradient, is deterministic, and includes no shot noise.",
  ],
};

export default function VQEH2Page() {
  const [bondLength, setBondLength] = useState(INITIAL_BOND_LENGTH);
  const [startTheta, setStartTheta] = useState(INITIAL_THETA);
  const [results, setResults] = useState<VqeResultPoint[]>([]);

  const run = useMemo<VqeRun>(() => {
    const hamiltonian = h2Hamiltonian(bondLength);
    return {
      hamiltonian,
      exactEnergy: exactDiagonalize(hamiltonian).groundEnergy,
      trace: traceVQE(hamiltonian, startTheta),
    };
  }, [bondLength, startTheta]);

  const steps = run.trace.length - 1;
  const stepMs = Math.min(STEP_MS, MAX_RUN_MS / Math.max(steps, 1));
  const { clock, reducedMotion } = useStageClockController({ duration: Math.max(steps, 1) * stepMs, stepMs });
  // Under reduced motion the clock rests on the result; start from the top here too.
  useLayoutEffect(() => clock.reset(), [clock]);

  // Holds still during playback, so the task and the stage text do not race it.
  const settledStep = useSettledStep(clock, steps);
  const theta = run.trace[settledStep];
  const { energy } = analyticEnergyAndGradient(run.hamiltonian, theta);
  const optimized = steps > 0 && settledStep === steps;

  useEffect(() => {
    if (!optimized) return;
    setResults((previous) => [
      ...previous.filter((point) => point.bondLength !== bondLength),
      { bondLength, energy },
    ]);
  }, [optimized, bondLength, energy]);

  const changeBondLength = (next: number) => {
    clock.reset();
    setBondLength(next);
  };
  const changeTheta = (next: number) => {
    clock.reset();
    setStartTheta(next);
  };

  const narrativeCtx = {
    bondLength,
    theta: wrapAngle(theta),
    currentEnergy: energy,
    error: energy - run.exactEnergy,
    optimized,
  };

  return (
    <LabShell
      slug="vqe-h2"
      modelLabel="A calibrated model, not STO-3G integrals."
      seoDescription="Educational demonstration of the Variational Quantum Eigensolver on a calibrated two-qubit model of H2."
      description="Pull the two hydrogen atoms apart to change the energy landscape, then let the optimizer roll down to the lowest energy its one angle can reach."
      stage={
        <VqeStage run={run} clock={clock} results={results} onBondLengthChange={changeBondLength} settledStep={settledStep} />
      }
      readouts={<VqeReadouts run={run} clock={clock} />}
      controls={
        <VqeControls
          run={run}
          clock={clock}
          reducedMotion={reducedMotion}
          onBondLengthChange={changeBondLength}
          onThetaChange={changeTheta}
        />
      }
    >
      <VqeBondFigure run={run} clock={clock} results={results} />
      <section className="mb-12 max-w-prose">
        <h2 className="text-h3 text-text-primary">What this model is</h2>
        <p className="mt-4 text-body text-text-secondary">
          The Hamiltonian coefficients are smooth formulas with the exact nuclear repulsion 1/R, tuned so the
          ground energy is about −1.137 Ha near 0.735 Å, the standard H₂/STO-3G reference. Away from that point
          the curve shows the right shape, not reference values.
        </p>
        <p className="mt-4 text-body text-text-secondary">
          Its two single-qubit terms are equal, so the best angle is π/2 at every bond length and only the depth
          of the valley changes. “Exact” is the lowest energy among the |01⟩ and |10⟩ states this ansatz can reach.
        </p>
      </section>
      <LabNarrative config={NARRATIVE} ctx={narrativeCtx} />
    </LabShell>
  );
}
