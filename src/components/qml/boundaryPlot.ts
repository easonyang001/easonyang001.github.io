import type { Dataset } from "../../lib/qml/types.ts";
import { contourSegments, predictionGrid } from "../../lib/qml/trajectory.ts";
import { labPalette } from "../../lib/viz/labPalette.ts";
import type { StageFrame } from "../lab/stage/LabStage.tsx";
import type { StageClock } from "../lab/stage/stageClock.ts";

const GRID = 64;
/** Page background, to lift markers off the heatmap. */
const OUTLINE = "#020617";

export interface VqcPlotLayout {
  wide: boolean;
  /** The square input plane. */
  left: number;
  top: number;
  side: number;
  /** Column to its right, as tall as the plane. */
  columnLeft: number;
  columnWidth: number;
}

export function vqcPlotLayout(width: number, height: number): VqcPlotLayout {
  const wide = width >= 560;
  const pad = wide ? 24 : 12;
  const gap = wide ? 40 : 24;
  const top = wide ? 56 : 40;
  const side = Math.floor(Math.min(height - top - (wide ? 48 : 30), (width - 2 * pad - gap) * 0.64));
  const columnWidth = Math.min(width - 2 * pad - gap - side, side);
  const left = Math.round((width - side - gap - columnWidth) / 2);
  return { wide, left, top, side, columnLeft: left + side + gap, columnWidth };
}

const colorTable = Array.from({ length: 256 }, (_, i) =>
  labPalette.continuous(i / 255).match(/\d+/g)!.map(Number),
);

/**
 * Returns a `draw` for `<LabStage clock>`. Only weights are stored per epoch;
 * the heatmap is computed from them when the epoch changes.
 */
export function createBoundaryPainter(
  weights: number[][],
  layers: number,
  dataset: Dataset,
  clock: StageClock,
) {
  const heatmap = document.createElement("canvas");
  heatmap.width = GRID;
  heatmap.height = GRID;
  const heatmapContext = heatmap.getContext("2d");
  let contour: number[] = [];
  let shown = -1;

  const develop = (epoch: number) => {
    const grid = predictionGrid(weights[epoch], layers, GRID);
    const image = new ImageData(GRID, GRID);
    grid.forEach((p, i) => image.data.set([...colorTable[Math.round(p * 255)], 255], i * 4));
    heatmapContext?.putImageData(image, 0, 0);
    contour = contourSegments(grid, GRID, 0.5);
    shown = epoch;
  };

  return (context: CanvasRenderingContext2D, { width, height }: StageFrame) => {
    const epoch = Math.min(weights.length - 1, clock.getSnapshot().stepIndex);
    if (epoch !== shown) develop(epoch);
    const { left, top, side, wide } = vqcPlotLayout(width, height);

    // Samples sit at pixel centres, so the half-pixel rim is left out.
    context.drawImage(heatmap, 0.5, 0.5, GRID - 1, GRID - 1, left, top, side, side);

    const unit = side / (GRID - 1);
    context.beginPath();
    for (let i = 0; i < contour.length; i += 4) {
      context.moveTo(left + contour[i] * unit, top + contour[i + 1] * unit);
      context.lineTo(left + contour[i + 2] * unit, top + contour[i + 3] * unit);
    }
    context.strokeStyle = labPalette.target;
    context.lineWidth = 2;
    context.lineCap = "round";
    context.stroke();

    const radius = wide ? 5 : 4;
    context.strokeStyle = OUTLINE;
    for (const { x, label } of dataset) {
      const px = left + x[0] * side;
      const py = top + (1 - x[1]) * side;
      context.beginPath();
      if (label === 0) {
        context.arc(px, py, radius, 0, Math.PI * 2);
      } else {
        context.moveTo(px, py - radius - 1);
        context.lineTo(px + radius + 1, py + radius);
        context.lineTo(px - radius - 1, py + radius);
        context.closePath();
      }
      context.lineWidth = 3;
      context.stroke();
      context.fillStyle = label === 0 ? labPalette.categoryA : labPalette.categoryB;
      context.fill();
    }
  };
}
