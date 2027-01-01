import { exactDiagonalize } from "../../lib/chemistry/exact.ts";
import { h2Hamiltonian, MAX_BOND_LENGTH_ANGSTROM, MIN_BOND_LENGTH_ANGSTROM } from "../../lib/chemistry/h2data.ts";
import { analyticEnergyAndGradient } from "../../lib/chemistry/vqe.ts";
import { labPalette } from "../../lib/viz/labPalette.ts";
import type { StageClock } from "../lab/stage/stageClock.ts";
import PlotBall from "./PlotBall.tsx";
import { AXIS_STROKE, bondScale, GRID_STROKE, linear, PLOT_LEFT, PLOT_RIGHT, TICK_FILL, useBallTheta, type VqeRun } from "./vqePlot.ts";

const MIN_ENERGY = -1.2;
const MAX_ENERGY = -0.6;
const ENERGY_TICKS = [-1.2, -1, -0.8, -0.6];
const BOND_TICKS = [0, 0.5, 1, 1.5, 2, 2.5];
const CURVE_STEPS = 88;

const EXACT_CURVE = Array.from({ length: CURVE_STEPS + 1 }, (_, i) => {
  const r =
    MIN_BOND_LENGTH_ANGSTROM + (i / CURVE_STEPS) * (MAX_BOND_LENGTH_ANGSTROM - MIN_BOND_LENGTH_ANGSTROM);
  return { r, energy: exactDiagonalize(h2Hamiltonian(r)).groundEnergy };
});

/** A finished optimization: where the ball came to rest at one bond length. */
export interface VqeResultPoint {
  bondLength: number;
  energy: number;
}

interface PesChartProps {
  run: VqeRun;
  results: readonly VqeResultPoint[];
  clock: StageClock;
  width: number;
  height: number;
}

/** Ground energy against bond length. Shares its horizontal scale with the molecule. */
export default function PesChart({ run, results, clock, width, height }: PesChartProps) {
  const { hamiltonian } = run;
  const right = width - PLOT_RIGHT;
  const top = 26;
  const bottom = height - 22;
  const x = bondScale(width);
  const y = linear(MIN_ENERGY, MAX_ENERGY, bottom, top);
  const ball = useBallTheta(clock, run.trace);
  const currentX = x(hamiltonian.bondLength);

  return (
    <svg aria-hidden="true" width={width} height={height} className="block font-mono text-[11px]">
      <text x={PLOT_LEFT} y="14" fill={TICK_FILL}>Energy by bond length, Ha</text>
      {ENERGY_TICKS.map((tick) => (
        <g key={tick}>
          <line x1={PLOT_LEFT} x2={right} y1={y(tick)} y2={y(tick)} stroke={tick === MIN_ENERGY ? AXIS_STROKE : GRID_STROKE} />
          <text x={PLOT_LEFT - 8} y={y(tick) + 4} textAnchor="end" fill={TICK_FILL}>{tick}</text>
        </g>
      ))}
      {BOND_TICKS.map((tick) => (
        <text key={tick} x={x(tick)} y={bottom + 16} textAnchor="middle" fill={TICK_FILL}>
          {tick === MAX_BOND_LENGTH_ANGSTROM ? `${tick} Å` : tick}
        </text>
      ))}
      <line x1={currentX} x2={currentX} y1={top} y2={bottom} stroke={labPalette.categoryA} strokeOpacity="0.5" />
      <polyline
        points={EXACT_CURVE.map((p) => `${x(p.r).toFixed(1)},${y(p.energy).toFixed(1)}`).join(" ")}
        fill="none"
        stroke={labPalette.target}
        strokeWidth="1.5"
        strokeDasharray="5 4"
      />
      <text x={right} y={y(-0.948) - 10} textAnchor="end" fill={labPalette.target}>Exact</text>
      {results.map((point) => (
        <circle key={point.bondLength} cx={x(point.bondLength)} cy={y(point.energy)} r="4" fill={labPalette.categoryA} />
      ))}
      <PlotBall x={currentX} y={y(analyticEnergyAndGradient(hamiltonian, ball).energy)} top={top} />
    </svg>
  );
}
