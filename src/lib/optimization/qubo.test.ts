import { describe, expect, it } from "vitest";
import {
  QUBO_TEMPLATES,
  activeTerms,
  energySpectrum,
  enumerateBitstrings,
  evaluateQubo,
  quboEnergy,
} from "./qubo.ts";

describe("QUBO constraint penalties", () => {
  it("keeps feasibility separate and lets a sufficient penalty change the winner", () => {
    const matrix = [[-5, 0], [0, -4]];
    const unpenalized = evaluateQubo(matrix, 1, 0);
    const penalized = evaluateQubo(matrix, 1, 10);

    expect(unpenalized[0].feasible).toBe(false);
    expect(penalized[0].feasible).toBe(true);
    expect(penalized[0].energy).toBe(penalized[0].objectiveEnergy + penalized[0].penaltyEnergy);
  });
});

describe("Max-Cut template", () => {
  it("has energy equal to minus the number of cut edges", () => {
    const { matrix } = QUBO_TEMPLATES.find((item) => item.slug === "maxcut-triangle")!;
    for (const bits of enumerateBitstrings(3)) {
      const cut = [[0, 1], [0, 2], [1, 2]].filter(([i, j]) => bits[i] !== bits[j]).length;
      expect(quboEnergy(bits, matrix)).toBeCloseTo(-cut, 12);
    }
  });
});

describe("activeTerms", () => {
  it("sums to the energy of every assignment of every template", () => {
    for (const { matrix } of QUBO_TEMPLATES) {
      for (const bits of enumerateBitstrings(matrix.length)) {
        const sum = activeTerms(bits, matrix).reduce((total, term) => total + term.value, 0);
        expect(sum).toBeCloseTo(quboEnergy(bits, matrix), 12);
      }
    }
  });

  it("ignores the lower triangle", () => {
    expect(activeTerms([1, 1], [[1, 2], [9, 3]])).toEqual([
      { row: 0, col: 0, value: 1 },
      { row: 0, col: 1, value: 2 },
      { row: 1, col: 1, value: 3 },
    ]);
  });
});

describe("energySpectrum", () => {
  it("covers all assignments, lowest level first", () => {
    for (const { matrix } of QUBO_TEMPLATES) {
      const ranked = evaluateQubo(matrix);
      const { levels, levelOf } = energySpectrum(ranked);
      expect(levels.reduce((sum, level) => sum + level.degeneracy, 0)).toBe(2 ** matrix.length);
      expect(levels[0].energy).toBe(Math.min(...ranked.map((item) => item.energy)));
      for (let i = 1; i < levels.length; i++) expect(levels[i].energy).toBeGreaterThan(levels[i - 1].energy);
      ranked.forEach((item, i) => expect(levels[levelOf[i]].energy).toBeCloseTo(item.energy, 9));
    }
  });

  it("finds the six optimal cuts of a triangle", () => {
    expect(energySpectrum(evaluateQubo(QUBO_TEMPLATES[0].matrix)).levels).toEqual([
      { energy: -2, degeneracy: 6 },
      { energy: 0, degeneracy: 2 },
    ]);
  });

  it("merges levels that differ only by rounding", () => {
    // 0.1 + 0.2 and 0.3 are different floating-point numbers.
    const ranked = evaluateQubo([[0.1, 0, 0], [0, 0.2, 0], [0, 0, 0.3]]);
    expect(energySpectrum(ranked).levels.map((level) => level.degeneracy)).toEqual([1, 1, 1, 2, 1, 1, 1]);
  });
});
