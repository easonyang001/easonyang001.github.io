import { useSyncExternalStore } from "react";
import { thetaAtStep, wrapAngle } from "../../lib/chemistry/vqe.ts";
import type { MolecularHamiltonian } from "../../lib/chemistry/types.ts";
import type { StageClock } from "../lab/stage/stageClock.ts";

/** A rectangle inside the stage, in CSS pixels. */
export interface PlotBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface VqeRun {
  hamiltonian: MolecularHamiltonian;
  exactEnergy: number;
  /** Theta after every optimizer step; the first entry is the start angle. */
  trace: number[];
}

/** Room for the energy tick labels left of a plot. */
export const PLOT_LEFT = 44;
/** Right margin, wide enough for the atom's touch target at the longest bond. */
export const PLOT_RIGHT = 24;

/** All figures draw SVG at one unit per CSS pixel, so text keeps its real size. */
export const plotText = "font-mono text-[11px] leading-4 text-text-secondary";

export const TICK_FILL = "#94A3B8";
export const AXIS_STROKE = "#334155";
export const GRID_STROKE = "#1E293B";

/** Linear map from [min, max] to [from, to]. */
export const linear = (min: number, max: number, from: number, to: number) => (value: number) =>
  from + ((value - min) / (max - min)) * (to - from);

export const bondScale = (width: number) => linear(0, 2.5, PLOT_LEFT, width - PLOT_RIGHT);

/** The ball's angle now, between optimizer steps. Re-renders on every frame. */
export function useBallTheta(clock: StageClock, trace: readonly number[]): number {
  const getTheta = () =>
    wrapAngle(thetaAtStep(trace, clock.getSnapshot().progress * (trace.length - 1)));
  return useSyncExternalStore(clock.subscribe, getTheta, getTheta);
}
