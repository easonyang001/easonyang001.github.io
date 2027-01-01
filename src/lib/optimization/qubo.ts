export type Bit = 0 | 1;
export type Bitstring = Bit[];
export type QuboMatrix = number[][];

export interface QuboTemplate {
  slug: string;
  name: string;
  description: string;
  variables: string[];
  matrix: QuboMatrix;
}

export interface QuboSolution {
  bits: Bitstring;
  energy: number;
  objectiveEnergy: number;
  penaltyEnergy: number;
  feasible: boolean;
  violations: string[];
}

export const QUBO_TEMPLATES: QuboTemplate[] = [
  {
    slug: "maxcut-triangle",
    name: "Max-Cut triangle",
    description: "Split three connected nodes into groups 0 and 1. The energy is minus the number of cut edges.",
    variables: ["A", "B", "C"],
    // Each edge adds 2·xi·xj − xi − xj: −1 when its ends differ, otherwise 0.
    matrix: [
      [-2, 2, 2],
      [0, -2, 2],
      [0, 0, -2],
    ],
  },
  {
    slug: "portfolio",
    name: "Portfolio selection",
    description: "Select assets with return rewards and pairwise risk penalties.",
    variables: ["AI", "QC", "Cloud", "Energy"],
    matrix: [
      [-5, 2, 1, 3],
      [0, -4, 3, 1],
      [0, 0, -3, 2],
      [0, 0, 0, -6],
    ],
  },
  {
    slug: "coverage",
    name: "Sensor coverage",
    description: "Pick sensors with coverage rewards and overlap penalties.",
    variables: ["N", "E", "S", "W"],
    matrix: [
      [-4, 3, 1, 2],
      [0, -5, 2, 1],
      [0, 0, -4, 3],
      [0, 0, 0, -3],
    ],
  },
];

export function cloneMatrix(matrix: QuboMatrix): QuboMatrix {
  return matrix.map((row) => [...row]);
}

export function quboEnergy(bits: Bitstring, matrix: QuboMatrix): number {
  let energy = 0;
  for (let i = 0; i < bits.length; i++) {
    for (let j = i; j < bits.length; j++) {
      energy += matrix[i][j] * bits[i] * bits[j];
    }
  }
  return energy;
}

export function formatBitstring(bits: Bitstring): string {
  return bits.join("");
}

export function enumerateBitstrings(size: number): Bitstring[] {
  const count = 2 ** size;
  return Array.from({ length: count }, (_, value) =>
    Array.from({ length: size }, (_bit, index) => ((value >> (size - index - 1)) & 1) as Bit)
  );
}

export function evaluateQubo(
  matrix: QuboMatrix,
  requiredCount: number | null = null,
  penaltyStrength = 0
): QuboSolution[] {
  return enumerateBitstrings(matrix.length)
    .map((bits) => {
      const selected = bits.reduce<number>((sum, bit) => sum + bit, 0);
      const violations =
        requiredCount !== null && selected !== requiredCount
          ? [`selected ${selected}, expected ${requiredCount}`]
          : [];
      const objectiveEnergy = quboEnergy(bits, matrix);
      const penaltyEnergy = requiredCount === null ? 0 : penaltyStrength * Math.pow(selected - requiredCount, 2);
      return {
        bits,
        energy: objectiveEnergy + penaltyEnergy,
        objectiveEnergy,
        penaltyEnergy,
        feasible: violations.length === 0,
        violations,
      };
    })
    .sort((a, b) => a.energy - b.energy || formatBitstring(a.bits).localeCompare(formatBitstring(b.bits)));
}

export function greedyQubo(matrix: QuboMatrix): QuboSolution {
  const bits: Bitstring = Array.from({ length: matrix.length }, () => 0 as Bit);
  let improved = true;

  while (improved) {
    improved = false;
    let bestBits = bits;
    let bestEnergy = quboEnergy(bits, matrix);

    for (let i = 0; i < bits.length; i++) {
      const candidate = [...bits] as Bitstring;
      candidate[i] = candidate[i] === 1 ? 0 : 1;
      const energy = quboEnergy(candidate, matrix);
      if (energy < bestEnergy) {
        bestBits = candidate;
        bestEnergy = energy;
        improved = true;
      }
    }

    for (let i = 0; i < bits.length; i++) {
      bits[i] = bestBits[i];
    }
  }

  const energy = quboEnergy(bits, matrix);
  return { bits, energy, objectiveEnergy: energy, penaltyEnergy: 0, feasible: true, violations: [] };
}

export interface QuboTerm {
  /** Row and column in Q, with row ≤ col. Equal for a single-variable term. */
  row: number;
  col: number;
  value: number;
}

/** The non-zero entries of Q that this assignment switches on. They sum to its energy. */
export function activeTerms(bits: Bitstring, matrix: QuboMatrix): QuboTerm[] {
  const terms: QuboTerm[] = [];
  for (let row = 0; row < bits.length; row++) {
    for (let col = row; col < bits.length; col++) {
      if (bits[row] && bits[col] && matrix[row][col] !== 0) terms.push({ row, col, value: matrix[row][col] });
    }
  }
  return terms;
}

export interface EnergyLevel {
  energy: number;
  /** How many assignments share this energy. */
  degeneracy: number;
}

/** Sums of decimal coefficients can differ in the last digits; treat those as one level. */
const LEVEL_TOLERANCE = 1e-9;

export interface EnergySpectrum {
  /** Distinct energies, lowest first. */
  levels: EnergyLevel[];
  /** Level index of each entry of the ranked list. */
  levelOf: number[];
}

/** Groups a ranking from `evaluateQubo` into distinct energy levels. */
export function energySpectrum(ranked: QuboSolution[]): EnergySpectrum {
  const levels: EnergyLevel[] = [];
  const levelOf = ranked.map(({ energy }) => {
    const last = levels[levels.length - 1];
    if (last && Math.abs(energy - last.energy) <= LEVEL_TOLERANCE) last.degeneracy += 1;
    else levels.push({ energy, degeneracy: 1 });
    return levels.length - 1;
  });
  return { levels, levelOf };
}
