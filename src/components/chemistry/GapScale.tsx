import { analyticEnergyAndGradient, CHEMICAL_ACCURACY_HARTREE } from "../../lib/chemistry/vqe.ts";
import { labPalette } from "../../lib/viz/labPalette.ts";
import type { StageClock } from "../lab/stage/stageClock.ts";
import { AXIS_STROKE, linear, PLOT_LEFT, PLOT_RIGHT, TICK_FILL, useBallTheta, type VqeRun } from "./vqePlot.ts";

const TICKS = [
  { exponent: 0, label: "1 Ha" },
  { exponent: -3, label: "1 mHa" },
  { exponent: -6, label: "1 µHa" },
];
/** Gaps outside the scale are drawn at its ends. */
const clampExponent = (gap: number) => Math.min(0, Math.max(-6, Math.log10(Math.max(gap, 1e-12))));

/**
 * Energy above exact on a log scale. 1.6 mHa is thinner than a line on the
 * E(theta) plot, so chemical accuracy gets its own axis.
 */
export default function GapScale({ run, clock, width }: { run: VqeRun; clock: StageClock; width: number }) {
  const ball = useBallTheta(clock, run.trace);
  const gap = analyticEnergyAndGradient(run.hamiltonian, ball).energy - run.exactEnergy;
  const right = width - PLOT_RIGHT;
  const x = linear(0, -6, PLOT_LEFT, right);
  const bandStart = x(Math.log10(CHEMICAL_ACCURACY_HARTREE));
  return (
    <svg aria-hidden="true" width={width} height="54" className="block font-mono text-[11px]">
      <text x={PLOT_LEFT} y="12" fill={TICK_FILL}>Gap, log</text>
      <text x={right} y="12" textAnchor="end" fill={labPalette.target}>1.6 mHa band</text>
      <rect x={bandStart} y="18" width={right - bandStart} height="16" fill={labPalette.target} fillOpacity="0.14" />
      <line x1={bandStart} x2={bandStart} y1="18" y2="34" stroke={labPalette.target} />
      <line x1={PLOT_LEFT} x2={right} y1="26" y2="26" stroke={AXIS_STROKE} />
      <circle cx={x(clampExponent(gap))} cy="26" r="6" fill={labPalette.categoryA} stroke="#020617" strokeWidth="2" />
      {TICKS.map(({ exponent, label }) => (
        <text key={label} x={x(exponent)} y="50" textAnchor={exponent === 0 ? "start" : exponent === -6 ? "end" : "middle"} fill={TICK_FILL}>
          {label}
        </text>
      ))}
    </svg>
  );
}
