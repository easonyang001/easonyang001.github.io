import { describe, expect, it } from "vitest";
import {
  expectedGradientVariance,
  fillGradientHistogram,
  gradientDistributions,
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
