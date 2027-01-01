import { labPalette } from "../../lib/viz/labPalette.ts";
import type { TrainingTrajectory } from "../../lib/qml/trajectory.ts";
import { useAnnealingStep } from "../lab/annealing/useAnnealingStep.ts";
import type { StageClock } from "../lab/stage/stageClock.ts";

interface AngleDialsProps {
  trajectory: TrainingTrajectory;
  clock: StageClock;
}

const RADIUS = 16;
const SIZE = 2 * RADIUS + 2;

/** What training actually changes: one RY angle per qubit and layer. 0 points up. */
export default function AngleDials({ trajectory, clock }: AngleDialsProps) {
  const weights = trajectory.weights[useAnnealingStep(clock, trajectory.weights.length - 1)];
  const start = trajectory.weights[0];
  const layers = Array.from({ length: weights.length / 2 }, (_, i) => i);
  const hand = (angle: number) => `M${SIZE / 2} ${SIZE / 2}l${RADIUS * Math.sin(angle)} ${-RADIUS * Math.cos(angle)}`;
  return (
    <div className="grid grid-cols-[auto_repeat(4,minmax(0,1fr))] items-center gap-x-2 gap-y-2 font-mono text-[11px] leading-4 text-text-secondary">
      {[0, 1].map((qubit) => (
        <div key={qubit} className="contents">
          <span className="col-start-1">q{qubit}</span>
          {layers.map((layer) => (
            <svg key={layer} width={SIZE} height={SIZE} className="justify-self-center">
              <circle cx={SIZE / 2} cy={SIZE / 2} r={RADIUS} fill="none" stroke={labPalette.rejected} strokeOpacity="0.5" />
              <path d={hand(start[layer * 2 + qubit])} stroke={labPalette.rejected} strokeDasharray="3 2" />
              <path d={hand(weights[layer * 2 + qubit])} stroke={labPalette.categoryA} strokeWidth="2" strokeLinecap="round" />
            </svg>
          ))}
        </div>
      ))}
      <span className="col-start-1" />
      {layers.map((layer) => (
        <span key={layer} className="text-center">L{layer + 1}</span>
      ))}
    </div>
  );
}
