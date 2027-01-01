import {
  fillGradientHistogram,
  type CostScope,
  type GradientDistribution,
  type GradientVariancePoint,
} from "../../../lib/qml/barrenPlateau.ts";
import { labPalette } from "../../../lib/viz/labPalette.ts";
import type { StageFrame } from "../stage/LabStage.tsx";
import type { StageClock } from "../stage/stageClock.ts";

export const MAX_QUBITS = 12;
/** Histogram axis: fixed, so the distribution is seen to shrink. */
export const GRADIENT_RANGE = 2;
/** Odd, so that one bin is centered on zero. */
export const GRADIENT_BINS = 61;
/** Variance axis: 10^-6 to 1, which holds every setting of the model. */
export const VARIANCE_DECADES = 6;

/** Matches the stage background (panel.bg). */
const STAGE_COLOR = "#0B1220";
const TITLE_ROW = 24;
const AXIS_ROW = 18;

export const SCOPE_COLORS: Record<CostScope, string> = {
  global: labPalette.categoryA,
  local: labPalette.categoryB,
};

interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface PlateauLayout {
  /** Panels including title and axis labels. */
  gradients: Box;
  trend: Box;
  /** Plot areas inside them. */
  histogram: Box;
  variance: Box;
}

const plotArea = (panel: Box, gutterLeft: number, gutterRight: number): Box => ({
  left: panel.left + gutterLeft,
  top: panel.top + TITLE_ROW,
  width: panel.width - gutterLeft - gutterRight,
  height: panel.height - TITLE_ROW - AXIS_ROW,
});

/** Side by side when there is room, otherwise the histogram on top. */
export function plateauLayout(width: number, height: number): PlateauLayout {
  const left = 16;
  // The legend above the panels needs two lines on phones.
  const top = width < 480 ? 52 : 36;
  const innerWidth = width - left * 2;
  const innerHeight = height - top - 12;
  let gradients: Box;
  let trend: Box;
  if (width >= 600) {
    const gap = 32;
    const first = Math.round((innerWidth - gap) * 0.58);
    gradients = { left, top, width: first, height: innerHeight };
    trend = { left: left + first + gap, top, width: innerWidth - gap - first, height: innerHeight };
  } else {
    const gap = 14;
    const first = Math.round((innerHeight - gap) * 0.55);
    gradients = { left, top, width: innerWidth, height: first };
    trend = { left, top: top + first + gap, width: innerWidth, height: innerHeight - gap - first };
  }
  return { gradients, trend, histogram: plotArea(gradients, 0, 0), variance: plotArea(trend, 36, 10) };
}

const varianceY = (variance: number, plot: Box) =>
  plot.top + (-Math.log10(variance) / VARIANCE_DECADES) * plot.height;

const qubitsX = (qubits: number, plot: Box) =>
  plot.left + ((qubits - 1) / (MAX_QUBITS - 1)) * plot.width;

/** Global is a circle, local a triangle. */
function traceMark(context: CanvasRenderingContext2D, scope: CostScope, x: number, y: number, size: number) {
  context.beginPath();
  if (scope === "global") {
    context.arc(x, y, size, 0, Math.PI * 2);
  } else {
    context.moveTo(x, y - size - 1);
    context.lineTo(x + size + 1, y + size);
    context.lineTo(x - size - 1, y + size);
    context.closePath();
  }
}

/**
 * Returns a `draw` for `<LabStage clock>`. The clock's progress is the circuit
 * width, 1 to 12 qubits; between two widths each sample slides from one
 * distribution to the next. Distributions may come from any source, as long as
 * sample i at one width corresponds to sample i at the next.
 */
export function createPlateauPainter(
  distributions: GradientDistribution[],
  trends: Record<CostScope, GradientVariancePoint[]>,
  scope: CostScope,
  clock: StageClock,
) {
  const bins = new Uint32Array(GRADIENT_BINS);
  const order: CostScope[] = scope === "global" ? ["local", "global"] : ["global", "local"];

  return (context: CanvasRenderingContext2D, { width, height }: StageFrame) => {
    const { histogram, variance } = plateauLayout(width, height);
    const position = clock.getSnapshot().progress * (MAX_QUBITS - 1);
    const index = Math.min(MAX_QUBITS - 1, Math.floor(position + 1e-9));
    const next = Math.min(MAX_QUBITS - 1, index + 1);
    const blend = Math.max(0, position - index);

    // Gradients. The tallest bin always fills the plot, so the shape is what
    // changes: a wide bell, then a needle at zero.
    const tallest = fillGradientHistogram(
      bins,
      GRADIENT_RANGE,
      distributions[index].values,
      distributions[next].values,
      blend,
    );
    const baseline = histogram.top + histogram.height;
    const binWidth = histogram.width / GRADIENT_BINS;
    context.fillStyle = SCOPE_COLORS[scope];
    for (let bin = 0; bin < GRADIENT_BINS; bin++) {
      const barHeight = (bins[bin] / tallest) * histogram.height;
      context.fillRect(histogram.left + bin * binWidth + 0.5, baseline - barHeight, binWidth - 1, barHeight);
    }
    context.fillStyle = labPalette.rejected;
    context.globalAlpha = 0.4;
    context.fillRect(histogram.left, baseline, histogram.width, 1);
    context.globalAlpha = 1;
    context.fillRect(histogram.left + histogram.width / 2 - 0.5, baseline, 1, 5);

    // Variance, log scale: one rule every three decades.
    for (let decade = 0; decade <= VARIANCE_DECADES; decade += 3) {
      context.globalAlpha = decade === VARIANCE_DECADES ? 0.4 : 0.15;
      const y = variance.top + (decade / VARIANCE_DECADES) * variance.height;
      context.fillRect(variance.left, Math.round(y), variance.width, 1);
    }
    const markerX = qubitsX(position + 1, variance);
    context.globalAlpha = 0.5;
    context.fillRect(markerX - 0.5, variance.top, 1, variance.height);

    for (const item of order) {
      const points = trends[item];
      context.globalAlpha = item === scope ? 1 : 0.65;
      context.strokeStyle = SCOPE_COLORS[item];
      context.lineWidth = item === scope ? 2 : 1.5;
      context.beginPath();
      points.forEach((point, i) => {
        const x = qubitsX(point.qubits, variance);
        const y = varianceY(point.variance, variance);
        // The model is not fitted to the computed points, so no line joins them.
        if (i === 0 || point.source !== points[i - 1].source) context.moveTo(x, y);
        else context.lineTo(x, y);
      });
      context.stroke();
      // Filled marks: computed from circuits. Hollow ones: modeled.
      context.globalAlpha = 1;
      context.lineWidth = 1.5;
      for (const point of points) {
        context.fillStyle = point.source === "computed" ? SCOPE_COLORS[item] : STAGE_COLOR;
        traceMark(context, item, qubitsX(point.qubits, variance), varianceY(point.variance, variance), 3);
        context.fill();
        context.stroke();
      }
    }

    // Straight segments on a log axis, so the ring stays on the line; between
    // the last computed and first modeled width it crosses the gap.
    const points = trends[scope];
    const fromY = varianceY(points[index].variance, variance);
    const toY = varianceY(points[next].variance, variance);
    context.beginPath();
    context.arc(markerX, fromY + (toY - fromY) * blend, 7, 0, Math.PI * 2);
    context.strokeStyle = labPalette.target;
    context.stroke();
  };
}
