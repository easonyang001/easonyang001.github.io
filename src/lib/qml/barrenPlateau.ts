import { seededRandom } from "../optimization/annealing.ts";

export type CostScope = "local" | "global";

export interface GradientVariancePoint {
  qubits: number;
  variance: number;
  source: GradientSource;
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

/** Widths present in `computed` get the variance of those samples instead of the model's. */
export function varianceTrend({
  maxQubits,
  depth,
  scope,
  computed = [],
}: {
  maxQubits: number;
  depth: number;
  scope: CostScope;
  computed?: ComputedGradients;
}): GradientVariancePoint[] {
  return Array.from({ length: maxQubits }, (_item, index) => {
    const qubits = index + 1;
    return index < computed.length
      ? { qubits, variance: sampleVariance(computed[index][scope]), source: "computed" }
      : { qubits, variance: expectedGradientVariance(qubits, depth, scope), source: "model" };
  });
}

/**
 * Where a data point comes from: the closed-form model above, or the simulated
 * circuits below.
 */
export type GradientSource = "model" | "computed";

export interface GradientDistribution {
  qubits: number;
  source: GradientSource;
  values: Float64Array;
}

/**
 * Gradient samples for every width 1..maxQubits. Sample i uses the same random
 * draw at each modeled width, so it can be followed as the circuit grows.
 * Widths present in `computed` use those samples instead.
 */
export function gradientDistributions({
  maxQubits,
  computed = [],
  ...settings
}: {
  maxQubits: number;
  depth: number;
  scope: CostScope;
  samples: number;
  seed: number;
  computed?: ComputedGradients;
}): GradientDistribution[] {
  return Array.from({ length: maxQubits }, (_item, index) => {
    const qubits = index + 1;
    return index < computed.length
      ? { qubits, source: "computed", values: computed[index][settings.scope] }
      : {
          qubits,
          source: "model",
          values: Float64Array.from(
            sampleGradients({ ...settings, qubits }),
            (sample) => sample.value,
          ),
        };
  });
}

/** Widths up to this one are simulated; wider ones use the model. */
export const COMPUTED_MAX_QUBITS = 4;

/** Entry i holds the sampled gradients of both costs at i + 1 qubits. */
export type ComputedGradients = Record<CostScope, Float64Array>[];

/**
 * Both costs of the hardware-efficient ansatz: per layer, Ry then Rz on every
 * qubit and a CNOT chain 0-1, 1-2, ... from |0...0>. `angles` lists Ry, Rz for
 * each qubit of each layer.
 *
 * A cost is 1 - 2 P(measured qubits all read 0), in [-1, 1]. Global measures
 * every qubit, local only qubit 0.
 *
 * Same conventions as `simulate` in lib/quantum (the tests compare the two),
 * but on flat arrays: one figure needs thousands of circuits.
 */
export function ansatzCosts(qubits: number, angles: ArrayLike<number>): Record<CostScope, number> {
  const halves = Float64Array.from(angles, (angle) => angle / 2);
  return runAnsatz(qubits, halves.map(Math.cos), halves.map(Math.sin));
}

/** The circuit itself, given the cosine and sine of every half angle. */
function runAnsatz(qubits: number, cos: Float64Array, sin: Float64Array): Record<CostScope, number> {
  const size = 1 << qubits;
  const re = new Float64Array(size);
  const im = new Float64Array(size);
  re[0] = 1;
  for (let p = 0; p < cos.length; ) {
    for (let qubit = 0; qubit < qubits; qubit++) {
      const cy = cos[p];
      const sy = sin[p++];
      const cz = cos[p];
      const sz = sin[p++];
      const bit = size >> (qubit + 1);
      for (let i = 0; i < size; i++) {
        if (i & bit) continue;
        const j = i | bit;
        const re0 = cy * re[i] - sy * re[j];
        const im0 = cy * im[i] - sy * im[j];
        const re1 = sy * re[i] + cy * re[j];
        const im1 = sy * im[i] + cy * im[j];
        re[i] = re0 * cz + im0 * sz;
        im[i] = im0 * cz - re0 * sz;
        re[j] = re1 * cz - im1 * sz;
        im[j] = im1 * cz + re1 * sz;
      }
    }
    for (let control = 0; control + 1 < qubits; control++) {
      const controlBit = size >> (control + 1);
      const targetBit = controlBit >> 1;
      for (let i = 0; i < size; i++) {
        if (!(i & controlBit) || i & targetBit) continue;
        const j = i | targetBit;
        const reI = re[i];
        const imI = im[i];
        re[i] = re[j];
        im[i] = im[j];
        re[j] = reI;
        im[j] = imI;
      }
    }
  }
  let firstQubitZero = 0;
  for (let i = 0; i < size / 2; i++) firstQubitZero += re[i] * re[i] + im[i] * im[i];
  return {
    global: 1 - 2 * (re[0] * re[0] + im[0] * im[0]),
    local: 1 - 2 * firstQubitZero,
  };
}

/** Exact derivative of both costs by angle `k`, from two shifted circuits. */
export function parameterShift(
  qubits: number,
  angles: ArrayLike<number>,
  k: number,
): Record<CostScope, number> {
  const cos = new Float64Array(angles.length);
  const sin = new Float64Array(angles.length);
  for (let p = 0; p < angles.length; p++) {
    cos[p] = Math.cos(angles[p] / 2);
    sin[p] = Math.sin(angles[p] / 2);
  }
  const shifted = (shift: number) => {
    cos[k] = Math.cos((angles[k] + shift) / 2);
    sin[k] = Math.sin((angles[k] + shift) / 2);
    return runAnsatz(qubits, cos, sin);
  };
  const plus = shifted(Math.PI / 2);
  const minus = shifted(-Math.PI / 2);
  return { global: (plus.global - minus.global) / 2, local: (plus.local - minus.local) / 2 };
}

/**
 * Gradients of random circuits at 1..COMPUTED_MAX_QUBITS qubits: every angle is
 * uniform in [0, 2 pi), and the derivative is by the Ry angle of qubit 0 in the
 * middle layer. Yields after each sample so the caller can split the work.
 */
export function* computeGradients({
  depth,
  samples,
  seed,
}: {
  depth: number;
  samples: number;
  seed: number;
}): Generator<void, ComputedGradients> {
  const random = seededRandom(seed);
  const widths: ComputedGradients = [];
  for (let qubits = 1; qubits <= COMPUTED_MAX_QUBITS; qubits++) {
    const width = { global: new Float64Array(samples), local: new Float64Array(samples) };
    const angles = new Float64Array(2 * qubits * depth);
    const k = 2 * qubits * Math.floor(depth / 2);
    for (let i = 0; i < samples; i++) {
      for (let p = 0; p < angles.length; p++) angles[p] = 2 * Math.PI * random();
      const gradient = parameterShift(qubits, angles, k);
      width.global[i] = gradient.global;
      width.local[i] = gradient.local;
      yield;
    }
    widths.push(width);
  }
  return widths;
}

function sampleVariance(values: Float64Array): number {
  let sum = 0;
  let squares = 0;
  for (const value of values) {
    sum += value;
    squares += value * value;
  }
  const mean = sum / values.length;
  return squares / values.length - mean * mean;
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
