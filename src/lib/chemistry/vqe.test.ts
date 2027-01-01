import { describe, it, expect } from "vitest";
import { h2Hamiltonian, H2_EQUILIBRIUM_BOND_LENGTH_ANGSTROM } from "./h2data.ts";
import { hamiltonianMatrix, expectationValue } from "./hamiltonian.ts";
import { exactDiagonalize } from "./exact.ts";
import {
  optimizeVQE,
  ansatzState,
  analyticEnergyAndGradient,
  CHEMICAL_ACCURACY_HARTREE,
  thetaAtStep,
  traceVQE,
  wrapAngle,
} from "./vqe.ts";

describe("H2 Hamiltonian", () => {
  it("is Hermitian at every bond length", () => {
    for (let r = 0.3; r <= 2.5; r += 0.2) {
      const matrix = hamiltonianMatrix(h2Hamiltonian(r));
      for (let i = 0; i < 4; i++) {
        for (let j = 0; j < 4; j++) {
          expect(matrix[i][j].re).toBeCloseTo(matrix[j][i].re, 12);
          expect(matrix[i][j].im).toBeCloseTo(-matrix[j][i].im, 12);
        }
      }
    }
  });

  it("gives a real expectation value (imaginary part < 1e-12)", () => {
    const h = h2Hamiltonian(H2_EQUILIBRIUM_BOND_LENGTH_ANGSTROM);
    for (const theta of [0, 0.3, 1.1, 2.4, 4.7, 6.0]) {
      const { im } = expectationValue(h, ansatzState(theta));
      expect(Math.abs(im)).toBeLessThan(1e-12);
    }
  });
});

describe("VQE vs exact diagonalization", () => {
  it("matches the exact ground energy within 1e-6 Hartree at equilibrium", () => {
    const h = h2Hamiltonian(H2_EQUILIBRIUM_BOND_LENGTH_ANGSTROM);
    const exact = exactDiagonalize(h);
    const vqe = optimizeVQE(h, 0.1, 0.3, 300);
    expect(Math.abs(vqe.energy - exact.groundEnergy)).toBeLessThan(1e-6);
  });

  it("converges to the exact ground energy across the full bond-length scan", () => {
    for (let r = 0.3; r <= 2.5; r += 0.1) {
      const h = h2Hamiltonian(r);
      const exact = exactDiagonalize(h);
      const vqe = optimizeVQE(h, 0.1, 0.3, 300);
      expect(Math.abs(vqe.energy - exact.groundEnergy)).toBeLessThan(1e-6);
    }
  });

  it("analytic gradient matches finite differences", () => {
    const h = h2Hamiltonian(1.0);
    const eps = 1e-6;
    for (const theta of [0.2, 1.5, 3.1, 5.0]) {
      const { gradient } = analyticEnergyAndGradient(h, theta);
      const ePlus = analyticEnergyAndGradient(h, theta + eps).energy;
      const eMinus = analyticEnergyAndGradient(h, theta - eps).energy;
      const numeric = (ePlus - eMinus) / (2 * eps);
      expect(Math.abs(gradient - numeric)).toBeLessThan(1e-5);
    }
  });
});

describe("equilibrium reference", () => {
  it("has minimum energy at the calibrated equilibrium bond length", () => {
    let bestR = 0.3;
    let bestE = Infinity;
    for (let r = 0.3; r <= 2.5; r += 0.01) {
      const e = exactDiagonalize(h2Hamiltonian(r)).groundEnergy;
      if (e < bestE) {
        bestE = e;
        bestR = r;
      }
    }
    expect(bestR).toBeCloseTo(H2_EQUILIBRIUM_BOND_LENGTH_ANGSTROM, 1);
    expect(bestE).toBeCloseTo(-1.137, 2);
  });
});

describe("optimizer trace", () => {
  const scan = Array.from({ length: 23 }, (_, i) => 0.3 + i * 0.1);

  it("takes exactly the steps of optimizeVQE", () => {
    const h = h2Hamiltonian(1.1);
    const trace = traceVQE(h, 0.1);
    const { history } = optimizeVQE(h, 0.1, 0.3, trace.length - 1);
    expect(trace.map((theta) => analyticEnergyAndGradient(h, theta).energy)).toEqual(history);
  });

  it("only goes downhill, never below the exact energy, and ends within chemical accuracy", () => {
    for (const r of scan) {
      const h = h2Hamiltonian(r);
      const exact = exactDiagonalize(h).groundEnergy;
      const energies = traceVQE(h, 0.1).map((theta) => analyticEnergyAndGradient(h, theta).energy);
      energies.forEach((energy, i) => {
        expect(energy).toBeGreaterThanOrEqual(exact - 1e-12);
        if (i > 0) expect(energy).toBeLessThan(energies[i - 1]);
      });
      expect(energies[energies.length - 1] - exact).toBeLessThan(CHEMICAL_ACCURACY_HARTREE);
    }
  });

  it("does not move from a maximum, where the gradient is zero", () => {
    expect(traceVQE(h2Hamiltonian(0.735), 1.5 * Math.PI)).toHaveLength(1);
  });

  it("interpolates between steps and clamps at both ends", () => {
    expect([-1, 0, 0.5, 1.25, 2, 9].map((p) => thetaAtStep([0, 2, 6], p))).toEqual([0, 0, 1, 3, 6, 6]);
    expect(thetaAtStep([1.5], 0.7)).toBe(1.5);
  });

  it("wraps angles into one turn", () => {
    expect(wrapAngle(-Math.PI / 2)).toBeCloseTo(1.5 * Math.PI, 12);
    expect(wrapAngle(2.5 * Math.PI)).toBeCloseTo(Math.PI / 2, 12);
  });
});

// What the page tells readers about this calibrated model.
describe("model limits stated on the page", () => {
  it("has its minimum at theta = pi/2 for every bond length, because g1 = g2", () => {
    for (let r = 0.3; r <= 2.5; r += 0.2) {
      const h = h2Hamiltonian(r);
      expect(h.g1).toBe(h.g2);
      expect(analyticEnergyAndGradient(h, Math.PI / 2).energy).toBeCloseTo(exactDiagonalize(h).groundEnergy, 12);
    }
  });

  it("has a |00> level below the 'exact' energy, which covers only the |01>, |10> block", () => {
    const h = h2Hamiltonian(H2_EQUILIBRIUM_BOND_LENGTH_ANGSTROM);
    expect(hamiltonianMatrix(h)[0][0].re).toBeLessThan(exactDiagonalize(h).groundEnergy);
  });
});
