import { describe, expect, it } from "vitest";
import type { PlacedGate } from "../quantum/circuit.ts";
import { simulate } from "../quantum/simulator.ts";
import {
  ansatzCosts,
  computeGradients,
  expectedGradientVariance,
  fillGradientHistogram,
  gradientDistributions,
  parameterShift,
  shareNearZero,
  varianceTrend,
} from "./barrenPlateau.ts";

const settings = { maxQubits: 12, depth: 8, samples: 2000, seed: 11 };

describe("barren plateau scaling model", () => {
  it("halves the global variance per qubit and divides the local one by n", () => {
    const global = varianceTrend({ maxQubits: 12, depth: 8, scope: "global" });
    const local = varianceTrend({ maxQubits: 12, depth: 8, scope: "local" });
    expect(global[7].variance / global[6].variance).toBeCloseTo(0.5, 10);
    expect(local[7].variance / local[0].variance).toBeCloseTo(1 / 8, 10);
  });

  it("samples every width with the modeled variance, reproducibly", () => {
    const widths = gradientDistributions({ ...settings, scope: "global" });
    expect(widths.map((item) => item.qubits)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    for (const { qubits, source, values } of widths) {
      const variance = values.reduce((sum, value) => sum + value * value, 0) / values.length;
      expect(source).toBe("model");
      expect(variance / expectedGradientVariance(qubits, 8, "global")).toBeCloseTo(1, 0);
    }
    expect(gradientDistributions({ ...settings, scope: "global" })).toEqual(widths);
  });

  it("concentrates samples near zero as the circuit widens", () => {
    const shares = gradientDistributions({ ...settings, scope: "global" }).map((item) =>
      shareNearZero(item.values, 0.05),
    );
    for (let i = 1; i < shares.length; i++) expect(shares[i]).toBeGreaterThanOrEqual(shares[i - 1]);
    expect(shares[0]).toBeLessThan(0.2);
    expect(shares[11]).toBeGreaterThan(0.99);
  });
});

const COMPUTED_SETTINGS = { depth: 8, samples: 2000, seed: 11 };

function compute(settings: { depth: number; samples: number; seed: number }) {
  const run = computeGradients(settings);
  let step = run.next();
  while (!step.done) step = run.next();
  return step.value;
}

describe("gradients computed from circuits", () => {
  // Two layers on three qubits.
  const angles = [0.3, 1.1, 2.4, 0.7, 5.1, 3.3, 1.9, 4.2, 0.5, 2.8, 3.7, 6.0];

  it("simulates the same circuit as the shared simulator", () => {
    const gates: PlacedGate[] = [];
    let column = 0;
    const add = (gate: Omit<PlacedGate, "id" | "column">) =>
      gates.push({ ...gate, id: String(column), column: column++ });
    for (let layer = 0; layer < 2; layer++) {
      for (let qubit = 0; qubit < 3; qubit++) {
        add({ name: "Ry", qubit, param: angles[layer * 6 + qubit * 2] });
        add({ name: "Rz", qubit, param: angles[layer * 6 + qubit * 2 + 1] });
      }
      add({ name: "CNOT", control: 0, qubit: 1 });
      add({ name: "CNOT", control: 1, qubit: 2 });
    }
    const { probabilities } = simulate({ numQubits: 3, gates });
    const firstQubitZero = probabilities.slice(0, 4).reduce((sum, p) => sum + p, 0);
    const costs = ansatzCosts(3, angles);
    expect(costs.global).toBeCloseTo(1 - 2 * probabilities[0], 12);
    expect(costs.local).toBeCloseTo(1 - 2 * firstQubitZero, 12);
  });

  it("gets the same derivative from the parameter shift as from finite differences", () => {
    const h = 1e-5;
    const moved = (k: number, by: number) =>
      ansatzCosts(3, angles.map((angle, p) => (p === k ? angle + by : angle)));
    for (let k = 0; k < angles.length; k++) {
      const shift = parameterShift(3, angles, k);
      const plus = moved(k, h);
      const minus = moved(k, -h);
      expect(shift.global).toBeCloseTo((plus.global - minus.global) / (2 * h), 8);
      expect(shift.local).toBeCloseTo((plus.local - minus.local) / (2 * h), 8);
    }
    // One Ry on |0>: the cost is -cos(angle).
    expect(parameterShift(1, [0.8, 0], 0).global).toBeCloseTo(Math.sin(0.8), 12);
  });

  it("is reproducible and loses global variance with every qubit", () => {
    const computed = compute(COMPUTED_SETTINGS);
    expect(compute(COMPUTED_SETTINGS)).toEqual(computed);
    const trend = (scope: "global" | "local") =>
      varianceTrend({ maxQubits: 5, depth: 8, scope, computed });
    const global = trend("global");
    expect(global.map((point) => point.source)).toEqual([
      "computed", "computed", "computed", "computed", "model",
    ]);
    for (let i = 1; i < 4; i++) expect(global[i].variance).toBeLessThan(global[i - 1].variance * 0.6);
    // With one qubit the two costs are the same; with four, local keeps more.
    expect(trend("local")[0].variance).toBe(global[0].variance);
    expect(trend("local")[3].variance).toBeGreaterThan(global[3].variance * 2);
  });

  it("replaces the model only at the computed widths", () => {
    const computed = compute({ depth: 2, samples: 50, seed: 3 });
    const settings = { maxQubits: 6, depth: 2, samples: 50, seed: 3, scope: "local" as const };
    const mixed = gradientDistributions({ ...settings, computed });
    expect(mixed[3]).toEqual({ qubits: 4, source: "computed", values: computed[3].local });
    expect(mixed.slice(4)).toEqual(gradientDistributions(settings).slice(4));
  });
});

describe("fillGradientHistogram", () => {
  it("keeps every sample, with out-of-range values in the end bins", () => {
    const bins = new Uint32Array(5);
    expect(fillGradientHistogram(bins, 1, Float64Array.of(-9, -0.5, 0, 0.1, 0.5, 1, 9))).toBe(2);
    expect([...bins]).toEqual([1, 1, 2, 1, 2]);
  });

  it("moves samples between two widths", () => {
    const bins = new Uint32Array(5);
    fillGradientHistogram(bins, 1, Float64Array.of(1), Float64Array.of(0), 0.5);
    expect([...bins]).toEqual([0, 0, 0, 1, 0]);
  });
});
