import { seededRandom } from "../optimization/annealing.ts";

export type CostScope = "local" | "global";

export interface GradientVariancePoint {
  qubits: number;
  variance: number;
}

export interface GradientSample {
  index: number;
  value: number;
}

function gaussian(random: () => number): number {
  const u1 = Math.max(random(), 1e-9);
  const u2 = random();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

export function expectedGradientVariance(qubits: number, depth: number, scope: CostScope): number {
  const widthScale = scope === "global" ? Math.pow(0.5, qubits) : 1 / Math.max(1, qubits);
  const depthScale = Math.exp(-0.12 * depth);
  return widthScale * depthScale;
}

export function sampleGradients({
  qubits,
  depth,
  scope,
  samples,
  seed,
}: {
  qubits: number;
  depth: number;
  scope: CostScope;
  samples: number;
  seed: number;
}): GradientSample[] {
  const random = seededRandom(seed);
  const std = Math.sqrt(expectedGradientVariance(qubits, depth, scope));
  return Array.from({ length: samples }, (_item, index) => ({
    index,
    value: gaussian(random) * std,
  }));
}

export function varianceTrend({
  maxQubits,
  depth,
  scope,
}: {
  maxQubits: number;
  depth: number;
  scope: CostScope;
}): GradientVariancePoint[] {
  return Array.from({ length: maxQubits }, (_item, index) => {
    const qubits = index + 1;
    return { qubits, variance: expectedGradientVariance(qubits, depth, scope) };
  });
}

/**
 * Where a data point comes from. Everything here is the closed-form model
 * above; gradients measured on simulated circuits would be "computed".
 */
export type GradientSource = "model" | "computed";

export interface GradientDistribution {
  qubits: number;
  source: GradientSource;
  values: Float64Array;
}

/**
 * Gradient samples for every width 1..maxQubits. Sample i uses the same random
 * draw at each width, so it can be followed as the circuit grows.
 */
export function gradientDistributions({
  maxQubits,
  ...settings
}: {
  maxQubits: number;
  depth: number;
  scope: CostScope;
  samples: number;
  seed: number;
}): GradientDistribution[] {
  return Array.from({ length: maxQubits }, (_item, index) => ({
    qubits: index + 1,
    source: "model",
    values: Float64Array.from(
      sampleGradients({ ...settings, qubits: index + 1 }),
      (sample) => sample.value,
    ),
  }));
}

/**
 * Counts samples in equal bins over [-range, range]; the end bins also take
 * everything beyond. `blend` in [0, 1] moves each sample from `from` to `to`.
 * Fills `bins` in place and returns the tallest count.
 */
export function fillGradientHistogram(
  bins: Uint32Array,
  range: number,
  from: Float64Array,
  to: Float64Array = from,
  blend = 0,
): number {
  bins.fill(0);
  const scale = bins.length / (2 * range);
  let tallest = 0;
  for (let i = 0; i < from.length; i++) {
    const value = from[i] + (to[i] - from[i]) * blend;
    const bin = Math.min(bins.length - 1, Math.max(0, Math.floor((value + range) * scale)));
    bins[bin] += 1;
    if (bins[bin] > tallest) tallest = bins[bin];
  }
  return tallest;
}

/** Share of samples with |gradient| at or below `threshold`. */
export function shareNearZero(values: Float64Array, threshold: number): number {
  let count = 0;
  for (const value of values) if (Math.abs(value) <= threshold) count += 1;
  return values.length === 0 ? 0 : count / values.length;
}
