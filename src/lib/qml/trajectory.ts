import { simulate } from "../quantum/simulator.ts";
import { buildVqcCircuit } from "./ansatz.ts";
import { binaryCrossEntropy, clipProbability } from "./cost.ts";
import { initWeights } from "./train.ts";
import type { Dataset } from "./types.ts";

const SHIFT = Math.PI / 2;
const CORNERS: [number, number][] = [[0, 0], [0, 1], [1, 0], [1, 1]];

export type Predictor = (x0: number, x1: number) => number;

/**
 * Same value as `predict`, for many inputs at one set of weights. Angle
 * encoding gives cos(πx/2)|0⟩ + sin(πx/2)|1⟩ on each qubit, and the trainable
 * layers are linear, so four simulated runs (one per basis state) fix the
 * output for every input. RY and CNOT are real, so the amplitudes are too.
 */
export function createPredictor(weights: number[], layers: number): Predictor {
  // Amplitudes of |10⟩ and |11⟩: the outcomes where qubit 0 reads 1.
  const rows = CORNERS.map((corner) => simulate(buildVqcCircuit(corner, weights, layers)).statevector);
  const [a0, a1, a2, a3] = rows.map((state) => state[2].re);
  const [b0, b1, b2, b3] = rows.map((state) => state[3].re);
  return (x0, x1) => {
    const c0 = Math.cos((Math.PI * x0) / 2);
    const s0 = Math.sin((Math.PI * x0) / 2);
    const c1 = Math.cos((Math.PI * x1) / 2);
    const s1 = Math.sin((Math.PI * x1) / 2);
    const a = a0 * c0 * c1 + a1 * c0 * s1 + a2 * s0 * c1 + a3 * s0 * s1;
    const b = b0 * c0 * c1 + b1 * c0 * s1 + b2 * s0 * c1 + b3 * s0 * s1;
    return a * a + b * b;
  };
}

/** Same gradient as `parameterShiftGradient`, sharing each shifted circuit across the dataset. */
function shiftGradient(dataset: Dataset, weights: number[], layers: number, predictions: number[]): number[] {
  return weights.map((_, k) => {
    const shifted = (by: number) =>
      createPredictor(weights.map((w, i) => (i === k ? w + by : w)), layers);
    const plus = shifted(SHIFT);
    const minus = shifted(-SHIFT);
    let total = 0;
    dataset.forEach(({ x, label }, i) => {
      const p = clipProbability(predictions[i]);
      const slope = label === 1 ? -1 / p : 1 / (1 - p);
      total += (slope * (plus(x[0], x[1]) - minus(x[0], x[1]))) / 2;
    });
    return total / dataset.length;
  });
}

export interface TrainingRun {
  dataset: Dataset;
  layers: number;
  learningRate: number;
  seed: number;
  epochs: number;
}

/** One entry per epoch; epoch 0 is the untrained circuit. */
export interface TrainingTrajectory {
  weights: number[][];
  losses: number[];
  accuracies: number[];
}

/**
 * The whole training run, kept as weights so that any epoch can be redrawn.
 * Deterministic, and a shorter run is a prefix of a longer one.
 */
export function trainTrajectory({ dataset, layers, learningRate, seed, epochs }: TrainingRun): TrainingTrajectory {
  const run: TrainingTrajectory = { weights: [], losses: [], accuracies: [] };
  let weights = initWeights(layers, seed);
  for (let epoch = 0; ; epoch++) {
    const predict = createPredictor(weights, layers);
    const predictions = dataset.map(({ x }) => predict(x[0], x[1]));
    const count = dataset.length;
    run.weights.push(weights);
    run.losses.push(dataset.reduce((sum, { label }, i) => sum + binaryCrossEntropy(predictions[i], label), 0) / count);
    run.accuracies.push(dataset.filter(({ label }, i) => (predictions[i] >= 0.5 ? 1 : 0) === label).length / count);
    if (epoch >= epochs) return run;
    const gradient = shiftGradient(dataset, weights, layers, predictions);
    weights = weights.map((w, i) => w - learningRate * gradient[i]);
  }
}

/** Predictions on a `size` × `size` grid over the unit square, row 0 at x1 = 1 (top). */
export function predictionGrid(weights: number[], layers: number, size: number): Float32Array {
  const predict = createPredictor(weights, layers);
  const grid = new Float32Array(size * size);
  for (let row = 0; row < size; row++) {
    for (let column = 0; column < size; column++) {
      grid[row * size + column] = predict(column / (size - 1), 1 - row / (size - 1));
    }
  }
  return grid;
}

/**
 * Where a grid crosses `level`, as segments x1, y1, x2, y2 in grid units
 * (marching squares; a saddle cell is split by its centre value).
 */
export function contourSegments(grid: Float32Array, size: number, level: number): number[] {
  const segments: number[] = [];
  for (let row = 0; row < size - 1; row++) {
    for (let column = 0; column < size - 1; column++) {
      const corners = [
        [column, row, grid[row * size + column]],
        [column + 1, row, grid[row * size + column + 1]],
        [column + 1, row + 1, grid[(row + 1) * size + column + 1]],
        [column, row + 1, grid[(row + 1) * size + column]],
      ];
      const points: number[][] = [];
      for (let side = 0; side < 4; side++) {
        const [x, y, from] = corners[side];
        const [nextX, nextY, to] = corners[(side + 1) % 4];
        if (from >= level === to >= level) continue;
        const t = (level - from) / (to - from);
        points.push([x + (nextX - x) * t, y + (nextY - y) * t]);
      }
      if (points.length === 4) {
        // Crossings run top, right, bottom, left. Cut off the two corners
        // that disagree with the centre.
        const centre = corners.reduce((sum, corner) => sum + corner[2], 0) / 4;
        if (centre >= level !== corners[0][2] >= level) points.unshift(points.pop()!);
      }
      for (let i = 0; i + 1 < points.length; i += 2) segments.push(...points[i], ...points[i + 1]);
    }
  }
  return segments;
}
