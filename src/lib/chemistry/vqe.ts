import type { Complex } from "../quantum/types.ts";
import { expectationValue } from "./hamiltonian.ts";
import type { MolecularHamiltonian } from "./types.ts";

/** |psi(theta)> = exp(-i*theta*Y0X1/2)|01>, confined to the {|01>,|10>} subspace. */
export function ansatzState(theta: number): Complex[] {
  const c = Math.cos(theta / 2);
  const s = Math.sin(theta / 2);
  return [
    { re: 0, im: 0 },
    { re: c, im: 0 },
    { re: s, im: 0 },
    { re: 0, im: 0 },
  ];
}

export function energyAtTheta(h: MolecularHamiltonian, theta: number): number {
  return expectationValue(h, ansatzState(theta)).re;
}

/**
 * Closed-form energy and analytic gradient. Because the ansatz stays inside
 * the real symmetric {|01>,|10>} block, E(theta) = A + B*cos(theta) +
 * C*sin(theta) exactly — no finite-difference approximation needed.
 */
export function analyticEnergyAndGradient(
  h: MolecularHamiltonian,
  theta: number
): { energy: number; gradient: number } {
  const H22 = h.g0 + h.g1 - h.g2 - h.g3;
  const H33 = h.g0 - h.g1 + h.g2 - h.g3;
  const H23 = h.g4 + h.g5;
  const A = (H22 + H33) / 2;
  const B = (H22 - H33) / 2;

  const energy = A + B * Math.cos(theta) + H23 * Math.sin(theta);
  const gradient = -B * Math.sin(theta) + H23 * Math.cos(theta);
  return { energy, gradient };
}

export function scanEnergyCurve(h: MolecularHamiltonian, steps = 200): { theta: number; energy: number }[] {
  const points: { theta: number; energy: number }[] = [];
  for (let i = 0; i <= steps; i++) {
    const theta = (i / steps) * 2 * Math.PI;
    points.push({ theta, energy: analyticEnergyAndGradient(h, theta).energy });
  }
  return points;
}

export interface VqeResult {
  theta: number;
  energy: number;
  history: number[];
}

/** Gradient descent using the exact analytic gradient, from theta0. */
export function optimizeVQE(
  h: MolecularHamiltonian,
  theta0 = 0,
  learningRate = 0.3,
  iterations = 100
): VqeResult {
  let theta = theta0;
  const history: number[] = [analyticEnergyAndGradient(h, theta).energy];
  for (let i = 0; i < iterations; i++) {
    const { gradient } = analyticEnergyAndGradient(h, theta);
    theta -= learningRate * gradient;
    history.push(analyticEnergyAndGradient(h, theta).energy);
  }
  return { theta, energy: analyticEnergyAndGradient(h, theta).energy, history };
}

/** 1 kcal/mol, the usual "chemical accuracy" target, in Hartree. */
export const CHEMICAL_ACCURACY_HARTREE = 0.0016;

/**
 * Theta after every step of the same descent as `optimizeVQE`, starting with
 * `theta0`. Stops once the gradient is below `tolerance` (Hartree per radian),
 * which is the only signal a real optimizer has: it never sees the exact
 * energy. A start on a flat spot, such as a maximum, therefore stays there.
 */
export function traceVQE(
  h: MolecularHamiltonian,
  theta0: number,
  { learningRate = 0.3, maxSteps = 300, tolerance = 1e-3 } = {}
): number[] {
  const thetas = [theta0];
  let theta = theta0;
  for (let i = 0; i < maxSteps; i++) {
    const { gradient } = analyticEnergyAndGradient(h, theta);
    if (Math.abs(gradient) < tolerance) break;
    theta -= learningRate * gradient;
    thetas.push(theta);
  }
  return thetas;
}

/** Theta at a fractional step of a trace, for drawing between two steps. */
export function thetaAtStep(trace: readonly number[], position: number): number {
  const last = trace.length - 1;
  const clamped = Math.min(Math.max(position, 0), last);
  const index = Math.min(Math.floor(clamped), Math.max(last - 1, 0));
  const next = trace[Math.min(index + 1, last)];
  return trace[index] + (next - trace[index]) * (clamped - index);
}

/** The same angle in [0, 2 pi). The ansatz energy repeats with that period. */
export function wrapAngle(theta: number): number {
  const turn = 2 * Math.PI;
  return ((theta % turn) + turn) % turn;
}
