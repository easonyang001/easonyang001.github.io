import type { AnnealingEnsemble } from "../../../lib/optimization/annealing.ts";
import { labPalette } from "../../../lib/viz/labPalette.ts";
import type { StageClock } from "../stage/stageClock.ts";
import type { StageFrame } from "../stage/LabStage.tsx";

/** Positions run 0..100, one histogram column each. */
const COLUMNS = 101;
const WALKER_RADIUS = 4.5;
/** Matches the stage background (panel.bg), to separate overlapping walkers. */
const GAP_COLOR = "#0B1220";

export interface EnsemblePlotLayout {
  left: number;
  right: number;
  /** Landscape: energy axis from `bottom` (lowest) to `top` (highest). */
  top: number;
  bottom: number;
  /** Histogram below it, on the same position axis. */
  histogramTop: number;
  histogramBottom: number;
}

export function ensemblePlotLayout(width: number, height: number): EnsemblePlotLayout {
  const histogramBottom = height - 32;
  const histogramHeight = Math.round(height * 0.2);
  const histogramTop = histogramBottom - histogramHeight;
  return {
    left: 32,
    right: width - 16,
    top: 56,
    bottom: histogramTop - 24,
    histogramTop,
    histogramBottom,
  };
}

export function positionToX(position: number, { left, right }: EnsemblePlotLayout): number {
  return left + (position / (COLUMNS - 1)) * (right - left);
}

/**
 * Returns a `draw` for `<LabStage clock>`. Everything that depends only on the
 * data or the size is built here or on resize; painting a frame reuses it and
 * allocates nothing. Between two steps walkers slide along the landscape.
 */
export function createEnsemblePainter(
  ensemble: AnnealingEnsemble,
  /** Energy at each position 0..100. */
  energies: Float64Array,
  /** Temperature after each step. */
  temperatures: Float64Array,
  clock: StageClock,
) {
  const { basin, peakCount, positions, steps, walkers } = ensemble;
  const minEnergy = Math.min(...energies);
  const maxEnergy = Math.max(...energies);
  const columns = new Float32Array(COLUMNS);
  let layout: EnsemblePlotLayout | null = null;
  let curve = new Path2D();
  let width = 0;
  let height = 0;

  const resize = (frame: StageFrame) => {
    ({ width, height } = frame);
    const next = ensemblePlotLayout(width, height);
    const scale = (next.bottom - next.top) / (maxEnergy - minEnergy);
    curve = new Path2D();
    for (let x = 0; x < COLUMNS; x++) {
      curve.lineTo(positionToX(x, next), next.bottom - (energies[x] - minEnergy) * scale);
    }
    layout = next;
    return next;
  };

  return (context: CanvasRenderingContext2D, frame: StageFrame) => {
    const plot = layout && width === frame.width && height === frame.height ? layout : resize(frame);
    const { left, right, top, bottom, histogramTop, histogramBottom } = plot;
    const unitX = (right - left) / (COLUMNS - 1);
    const unitY = (bottom - top) / (maxEnergy - minEnergy);

    const exact = clock.getSnapshot().progress * steps;
    const step = Math.min(steps, Math.floor(exact + 1e-9));
    const next = Math.min(steps, step + 1);
    const blend = Math.max(0, exact - step);

    // Global basin: a faint band through both plots, and a tick at its minimum.
    const bandLeft = Math.max(left, left + (basin.from - 0.5) * unitX);
    const bandRight = Math.min(right, left + (basin.to + 0.5) * unitX);
    context.fillStyle = labPalette.categoryA;
    context.globalAlpha = 0.07;
    context.fillRect(bandLeft, top, bandRight - bandLeft, histogramBottom - top);
    context.globalAlpha = 1;
    const minimumX = left + basin.minimumX * unitX;
    context.fillStyle = labPalette.target;
    context.fillRect(minimumX - 0.5, histogramBottom, 1, 6);
    context.fillRect(minimumX - 0.5, bottom + 8, 1, 8);

    context.fillStyle = labPalette.rejected;
    context.globalAlpha = 0.4;
    context.fillRect(left, histogramBottom, right - left, 1);
    context.globalAlpha = 1;

    // Temperature, drawn to the energy scale: a climb this tall is accepted
    // with probability 1/e. An arrowhead means it is taller than the plot.
    const temperature = temperatures[step] + (temperatures[next] - temperatures[step]) * blend;
    const barHeight = Math.min(bottom - top, temperature * unitY);
    context.fillRect(12, bottom - barHeight, 4, barHeight);
    context.fillRect(8, bottom, 12, 1);
    if (temperature * unitY > bottom - top) {
      context.beginPath();
      context.moveTo(8, top);
      context.lineTo(14, top - 8);
      context.lineTo(20, top);
      context.fill();
    }

    context.strokeStyle = labPalette.rejected;
    context.globalAlpha = 0.65;
    context.lineWidth = 1.5;
    context.stroke(curve);
    context.globalAlpha = 1;

    // Walkers: circle inside the global basin, triangle elsewhere. The lead
    // walker is painted last so that its ring stays visible.
    columns.fill(0);
    context.lineWidth = 1;
    const row = step * walkers;
    const nextRow = next * walkers;
    for (let walker = walkers - 1; walker >= 0; walker--) {
      const from = positions[row + walker];
      const to = positions[nextRow + walker];
      columns[from] += 1 - blend;
      columns[to] += blend;

      const position = from + (to - from) * blend;
      const cell = Math.min(COLUMNS - 2, Math.floor(position));
      const energy = energies[cell] + (energies[cell + 1] - energies[cell]) * (position - cell);
      const x = left + position * unitX;
      const y = bottom - (energy - minEnergy) * unitY;
      const inside = from >= basin.from && from <= basin.to;
      context.beginPath();
      if (inside) {
        context.arc(x, y, WALKER_RADIUS, 0, Math.PI * 2);
      } else {
        context.moveTo(x, y - WALKER_RADIUS - 1);
        context.lineTo(x + WALKER_RADIUS + 0.5, y + WALKER_RADIUS - 1);
        context.lineTo(x - WALKER_RADIUS - 0.5, y + WALKER_RADIUS - 1);
        context.closePath();
      }
      context.fillStyle = inside ? labPalette.categoryA : labPalette.categoryB;
      context.fill();
      context.strokeStyle = GAP_COLOR;
      context.stroke();
      if (walker === 0) {
        context.beginPath();
        context.arc(x, y, WALKER_RADIUS + 4, 0, Math.PI * 2);
        context.strokeStyle = labPalette.target;
        context.lineWidth = 1.5;
        context.stroke();
      }
    }

    // Histogram: how many walkers share each position.
    const barWidth = Math.max(1, unitX - 1);
    const unitCount = (histogramBottom - histogramTop) / peakCount;
    for (let position = 0; position < COLUMNS; position++) {
      const count = columns[position];
      if (count === 0) continue;
      context.fillStyle =
        position >= basin.from && position <= basin.to ? labPalette.categoryA : labPalette.categoryB;
      const barTop = count * unitCount;
      context.fillRect(left + position * unitX - barWidth / 2, histogramBottom - barTop, barWidth, barTop);
    }
  };
}
