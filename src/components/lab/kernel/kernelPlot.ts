import type { KernelKind } from "../../../lib/qml/kernel.ts";
import type { Dataset } from "../../../lib/qml/types.ts";
import { labPalette } from "../../../lib/viz/labPalette.ts";
import type { StageFrame } from "../stage/LabStage.tsx";

/** Row (point A) and column (point B) of a matrix cell. */
export type Pair = [number, number];

export const KERNELS: { kind: KernelKind; name: string }[] = [
  { kind: "quantum", name: "Quantum" },
  { kind: "rbf", name: "RBF" },
];

/** Page background, to lift marks off the heatmap. */
const OUTLINE = "#020617";
/** Design token border-strong. */
const FRAME = "#334155";
/** Design token accent. */
const MEASURED = "#8B5CF6";

interface Box {
  left: number;
  top: number;
  side: number;
}

export interface KernelLayout {
  wide: boolean;
  /** Same order as KERNELS. */
  matrices: Box[];
  scatter: Box;
  /** Similarity scale: beside the scatter plot when wide, below it otherwise. */
  scale: { left: number; top: number; width: number };
}

/** Wide: both matrices on top, the points below. Narrow: points left, matrices stacked right. */
export function kernelLayout(width: number, height: number): KernelLayout {
  if (width >= 560) {
    const gap = 40;
    const room = height - 44 - 44 - 20;
    const side = Math.floor(Math.min(room * 0.58, (width - 64 - gap) / 2));
    const left = Math.round((width - 2 * side - gap) / 2);
    const top = 44;
    const scatter = { left, top: top + side + 44, side: Math.min(room - side, side) };
    return {
      wide: true,
      matrices: [
        { left, top, side },
        { left: left + side + gap, top, side },
      ],
      scatter,
      scale: {
        left: left + scatter.side + gap,
        top: scatter.top,
        width: 2 * side - scatter.side,
      },
    };
  }
  const pad = 12;
  const gap = 20;
  const top = 28;
  const side = Math.floor((height - top - pad - 24) / 2);
  const points = Math.floor(Math.min(width - 2 * pad - gap - side, height - top - 36));
  const left = Math.round((width - points - gap - side) / 2);
  return {
    wide: false,
    matrices: [
      { left: left + points + gap, top, side },
      { left: left + points + gap, top: top + side + 24, side },
    ],
    scatter: { left, top, side: points },
    scale: { left, top: top + points + 8, width: points },
  };
}

function within({ left, top, side }: Box, x: number, y: number) {
  return x >= left && x < left + side && y >= top && y < top + side;
}

export function cellAt(layout: KernelLayout, n: number, x: number, y: number): Pair | null {
  const box = layout.matrices.find((matrix) => within(matrix, x, y));
  if (!box) return null;
  return [Math.floor(((y - box.top) / box.side) * n), Math.floor(((x - box.left) / box.side) * n)];
}

const pointX = (box: Box, x: number) => box.left + 10 + x * (box.side - 20);
const pointY = (box: Box, y: number) => box.top + 10 + (1 - y) * (box.side - 20);

/** Closest data point within a finger's reach, or null. */
export function pointAt({ scatter }: KernelLayout, dataset: Dataset, x: number, y: number): number | null {
  let nearest: number | null = null;
  let best = 16;
  dataset.forEach((point, index) => {
    const distance = Math.hypot(pointX(scatter, point.x[0]) - x, pointY(scatter, point.x[1]) - y);
    if (distance < best) {
      best = distance;
      nearest = index;
    }
  });
  return nearest;
}

function heatmap(matrix: number[][]): HTMLCanvasElement {
  const n = matrix.length;
  const canvas = document.createElement("canvas");
  canvas.width = n;
  canvas.height = n;
  const context = canvas.getContext("2d");
  matrix.forEach((row, i) =>
    row.forEach((value, j) => {
      if (!context) return;
      context.fillStyle = labPalette.continuous(value);
      context.fillRect(j, i, 1, 1);
    }),
  );
  return canvas;
}

/** Classes differ by shape as well as colour: circle 0, triangle 1. */
function marker(context: CanvasRenderingContext2D, label: number, x: number, y: number, radius: number) {
  context.beginPath();
  if (label === 0) {
    context.arc(x, y, radius, 0, Math.PI * 2);
  } else {
    context.moveTo(x, y - radius - 1);
    context.lineTo(x + radius + 1, y + radius);
    context.lineTo(x - radius - 1, y + radius);
    context.closePath();
  }
}

const classColor = (label: number) => (label === 0 ? labPalette.categoryA : labPalette.categoryB);

/** Renders the heatmaps once; the returned function paints the stage with one pair marked. */
export function createKernelPainter(matrices: Record<KernelKind, number[][]>, dataset: Dataset) {
  const images = KERNELS.map(({ kind }) => heatmap(matrices[kind]));
  const n = dataset.length;
  const split = dataset.filter((point) => point.label === 0).length;

  const drawMatrix = (context: CanvasRenderingContext2D, index: number, box: Box, measured: boolean, [i, j]: Pair) => {
    const { left, top, side } = box;
    context.imageSmoothingEnabled = false;
    context.drawImage(images[index], left, top, side, side);
    context.strokeStyle = measured ? MEASURED : FRAME;
    context.lineWidth = measured ? 2 : 1;
    context.strokeRect(left - 1, top - 1, side + 2, side + 2);

    // Which rows belong to which class.
    [
      { label: 0, from: 0, to: split },
      { label: 1, from: split, to: n },
    ].forEach(({ label, from, to }) => {
      const start = top + (from / n) * side + 1;
      const end = top + (to / n) * side - 1;
      const middle = (start + end) / 2;
      context.strokeStyle = classColor(label);
      context.fillStyle = classColor(label);
      context.lineWidth = 2;
      context.beginPath();
      context.moveTo(left - 8, start);
      context.lineTo(left - 8, middle - 7);
      context.moveTo(left - 8, middle + 7);
      context.lineTo(left - 8, end);
      context.stroke();
      marker(context, label, left - 8, middle, 3);
      context.fill();
    });

    const cell = side / n;
    const size = Math.max(cell + 4, 9);
    const x = left + (j + 0.5) * cell - size / 2;
    const y = top + (i + 0.5) * cell - size / 2;
    context.strokeStyle = OUTLINE;
    context.lineWidth = 5;
    context.strokeRect(x, y, size, size);
    context.strokeStyle = labPalette.target;
    context.lineWidth = 2;
    context.strokeRect(x, y, size, size);
  };

  const drawPoints = (context: CanvasRenderingContext2D, box: Box, wide: boolean, pair: Pair) => {
    const radius = wide ? 4 : 3.5;
    context.strokeStyle = FRAME;
    context.lineWidth = 1;
    context.strokeRect(box.left + 0.5, box.top + 0.5, box.side - 1, box.side - 1);
    dataset.forEach((point) => {
      marker(context, point.label, pointX(box, point.x[0]), pointY(box, point.x[1]), radius);
      context.fillStyle = classColor(point.label);
      context.fill();
    });

    const [a, b] = pair.map((index) => ({
      label: dataset[index].label,
      x: pointX(box, dataset[index].x[0]),
      y: pointY(box, dataset[index].x[1]),
    }));
    context.strokeStyle = labPalette.target;
    context.lineWidth = 1.5;
    context.beginPath();
    context.moveTo(a.x, a.y);
    context.lineTo(b.x, b.y);
    context.stroke();
    context.font = '500 12px "JetBrains Mono", monospace';
    context.textBaseline = "middle";
    context.textAlign = "center";
    const same = pair[0] === pair[1];
    (same ? [a] : [a, b]).forEach((point, index) => {
      marker(context, point.label, point.x, point.y, radius + 2);
      context.fillStyle = classColor(point.label);
      context.fill();
      context.lineWidth = 2;
      context.stroke();
      // Names sit on the outer side of the pair, kept inside the frame.
      const other = index === 0 ? b : a;
      const text = same ? "A B" : index === 0 ? "A" : "B";
      const half = same ? 14 : 6;
      const side = point.x < other.x || (point.x === other.x && index === 0) ? -1 : 1;
      let x = point.x + side * (radius + 8 + half);
      if (x - half < box.left || x + half > box.left + box.side) x = point.x - side * (radius + 8 + half);
      context.lineJoin = "round";
      context.strokeStyle = OUTLINE;
      context.lineWidth = 4;
      context.strokeText(text, x, point.y);
      context.fillStyle = labPalette.target;
      context.fillText(text, x, point.y);
      context.strokeStyle = labPalette.target;
    });
  };

  return (context: CanvasRenderingContext2D, { width, height }: StageFrame, measured: KernelKind, pair: Pair) => {
    const layout = kernelLayout(width, height);
    KERNELS.forEach(({ kind }, index) =>
      drawMatrix(context, index, layout.matrices[index], kind === measured, pair),
    );
    drawPoints(context, layout.scatter, layout.wide, pair);
  };
}
