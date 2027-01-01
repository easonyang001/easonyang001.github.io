import { useSyncExternalStore } from "react";
import { MAX_BOND_LENGTH_ANGSTROM, MIN_BOND_LENGTH_ANGSTROM } from "../../lib/chemistry/h2data.ts";
import { wrapAngle } from "../../lib/chemistry/vqe.ts";
import { primaryButton, secondaryButton } from "../lab/annealing/PlaybackControls.tsx";
import { useAnnealingStep } from "../lab/annealing/useAnnealingStep.ts";
import { LabSlider } from "../lab/controls/LabSlider.tsx";
import type { StageClock } from "../lab/stage/stageClock.ts";
import type { VqeRun } from "./vqePlot.ts";

interface VqeControlsProps {
  run: VqeRun;
  clock: StageClock;
  reducedMotion: boolean;
  onBondLengthChange: (bondLength: number) => void;
  onThetaChange: (theta: number) => void;
}

export default function VqeControls({ run, clock, reducedMotion, onBondLengthChange, onThetaChange }: VqeControlsProps) {
  const { hamiltonian, trace } = run;
  const getStatus = () => clock.getSnapshot().status;
  const status = useSyncExternalStore(clock.subscribe, getStatus, getStatus);
  const step = useAnnealingStep(clock, trace.length - 1);
  const stuck = trace.length === 1;

  let action = { label: "Optimize", run: clock.play };
  if (status === "playing") action = { label: "Pause", run: clock.pause };
  else if (reducedMotion) action = { label: "Optimize", run: clock.finish };
  else if (status === "paused" && step > 0) action = { label: "Resume", run: clock.play };
  else if (status === "ended") action = { label: "Optimize again", run: clock.play };

  return (
    <>
      <div className="flex gap-2" data-lab-control="optimize">
        <button type="button" onClick={action.run} disabled={stuck} className={`${primaryButton} disabled:cursor-not-allowed disabled:opacity-50`}>
          {action.label}
        </button>
        <button type="button" onClick={clock.step} disabled={stuck || status === "ended"} className={secondaryButton}>
          Step
        </button>
        <button type="button" onClick={clock.reset} className={secondaryButton}>
          Reset
        </button>
      </div>
      {stuck && (
        <p role="status" className="text-small text-text-secondary">
          The slope is almost zero here, so the optimizer has nothing to follow. Move θ to another start.
        </p>
      )}
      <div data-lab-control="bond-length">
        <LabSlider
          label="Bond length R"
          value={hamiltonian.bondLength}
          min={MIN_BOND_LENGTH_ANGSTROM}
          max={MAX_BOND_LENGTH_ANGSTROM}
          step={0.01}
          onChange={onBondLengthChange}
          format={(r) => `${r.toFixed(2)} Å`}
          valueText={(r) => `${r.toFixed(2)} angstrom`}
        />
      </div>
      <div data-lab-control="theta">
        <LabSlider
          label="Ansatz angle"
          value={Math.round(wrapAngle(trace[step]) * 100) / 100}
          min={0}
          max={6.28}
          step={0.01}
          onChange={onThetaChange}
          format={(theta) => `${theta.toFixed(2)} rad`}
          valueText={(theta) => `${theta.toFixed(2)} radians`}
        />
        <p className="text-small text-text-secondary">θ sets where the ball starts. Changing either slider rewinds it.</p>
      </div>
    </>
  );
}
