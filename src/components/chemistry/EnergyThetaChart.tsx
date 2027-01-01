import { useId, useMemo } from "react";
import { analyticEnergyAndGradient, scanEnergyCurve, wrapAngle } from "../../lib/chemistry/vqe.ts";
import { labPalette } from "../../lib/viz/labPalette.ts";
import { useAnnealingStep } from "../lab/annealing/useAnnealingStep.ts";
import type { StageClock } from "../lab/stage/stageClock.ts";
import PlotBall from "./PlotBall.tsx";
import { AXIS_STROKE, GRID_STROKE, linear, PLOT_LEFT, PLOT_RIGHT, TICK_FILL, useBallTheta, type VqeRun } from "./vqePlot.ts";

// Fixed for every bond length, so the valley visibly sinks and flattens. Short
// bonds rise above the top; that part of the curve is clipped.
const MIN_ENERGY = -1.25;
const MAX_ENERGY = 0.5;
const ENERGY_TICKS = [-1, -0.5, 0, 0.5];
const THETA_TICKS = ["0", "π/2", "π", "3π/2", "2π"];

interface EnergyThetaChartProps {
  run: VqeRun;
  clock: StageClock;
  width: number;
  height: number;
}

/** The optimizer as a ball on E(theta), with the steps it has already taken. */
export default function EnergyThetaChart({ run, clock, width, height }: EnergyThetaChartProps) {
  const { hamiltonian, exactEnergy, trace } = run;
  const clipId = useId();
  const right = width - PLOT_RIGHT;
  const top = 26;
  const bottom = height - 22;
  const x = linear(0, 2 * Math.PI, PLOT_LEFT, right);
  const y = linear(MIN_ENERGY, MAX_ENERGY, bottom, top);

  const points = useMemo(() => scanEnergyCurve(hamiltonian, 160), [hamiltonian]);
  const curve = points.map((p) => `${x(p.theta).toFixed(1)},${y(p.energy).toFixed(1)}`).join(" ");

  const energyAt = (theta: number) => analyticEnergyAndGradient(hamiltonian, theta).energy;
  const step = useAnnealingStep(clock, trace.length - 1);
  const ball = useBallTheta(clock, trace);
  const exactY = y(exactEnergy);

  return (
    <svg aria-hidden="true" width={width} height={height} className="block font-mono text-[11px]">
      <clipPath id={clipId}>
        <rect x={PLOT_LEFT} y={top} width={right - PLOT_LEFT} height={bottom - top} />
      </clipPath>
      <text x={PLOT_LEFT} y="14" fill={TICK_FILL}>E(θ), Ha</text>
      <text x={right} y="14" textAnchor="end" fill={TICK_FILL}>
        Step {step} / {trace.length - 1}
      </text>
      {ENERGY_TICKS.map((tick) => (
        <g key={tick}>
          <line x1={PLOT_LEFT} x2={right} y1={y(tick)} y2={y(tick)} stroke={GRID_STROKE} />
          <text x={PLOT_LEFT - 8} y={y(tick) + 4} textAnchor="end" fill={TICK_FILL}>{tick}</text>
        </g>
      ))}
      <line x1={PLOT_LEFT} x2={right} y1={bottom} y2={bottom} stroke={AXIS_STROKE} />
      {THETA_TICKS.map((tick, index) => (
        <text key={tick} x={x((index * Math.PI) / 2)} y={bottom + 16} textAnchor="middle" fill={TICK_FILL}>{tick}</text>
      ))}

      <line x1={PLOT_LEFT} x2={right} y1={exactY} y2={exactY} stroke={labPalette.target} strokeDasharray="5 4" />
      <text x={right - 4} y={exactY + 14 < bottom ? exactY + 14 : exactY - 5} textAnchor="end" fill={labPalette.target}>Exact</text>
      <g clipPath={`url(#${clipId})`}>
        <polyline points={curve} fill="none" stroke={labPalette.rejected} strokeWidth="1.5" />
        {trace.slice(0, step).map((theta, index) => (
          <circle key={index} cx={x(wrapAngle(theta))} cy={y(energyAt(theta))} r="2.5" fill={labPalette.categoryA} />
        ))}
      </g>
      <PlotBall x={x(ball)} y={y(energyAt(ball))} top={top} />
    </svg>
  );
}
