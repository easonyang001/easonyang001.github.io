export interface AnnealingLandscape {
  slug: string;
  name: string;
  description: string;
  /** Bottom of a valley that is not the global one, for starting every walker in the trap. */
  trapX: number;
  energyAt: (x: number) => number;
}

export interface AnnealingPoint {
  step: number;
  x: number;
  energy: number;
  bestX: number;
  bestEnergy: number;
  temperature: number;
  accepted: boolean;
  deltaEnergy: number;
  acceptanceProbability: number;
  candidateEnergy: number;
}

export const ANNEALING_LANDSCAPES: AnnealingLandscape[] = [
  {
    slug: "double-well",
    name: "Double well",
    description: "Two basins with one global minimum and one tempting local minimum.",
    trapX: 31,
    energyAt: (x) => {
      const left = Math.pow((x - 28) / 15, 2) - 2.8;
      const right = Math.pow((x - 76) / 18, 2) - 4.1;
      return Math.min(left, right) + 0.18 * Math.sin(x / 3);
    },
  },
  {
    slug: "rugged",
    name: "Rugged landscape",
    description: "Many shallow traps make the cooling schedule matter.",
    trapX: 31,
    energyAt: (x) =>
      0.0014 * Math.pow(x - 68, 2) +
      0.42 * Math.sin(x / 2.7) +
      0.24 * Math.cos(x / 1.4) -
      3.6,
  },
  {
    slug: "funnel",
    name: "Noisy funnel",
    description: "A broad funnel with small local fluctuations near the optimum.",
    trapX: 25,
    energyAt: (x) => Math.abs(x - 58) / 16 + 0.28 * Math.sin(x / 2.2) - 3.2,
  },
];

export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0xffffffff;
  };
}

export function sampleLandscape(
  landscape: AnnealingLandscape,
  size = 101
): { x: number; energy: number }[] {
  return Array.from({ length: size }, (_item, x) => ({ x, energy: landscape.energyAt(x) }));
}

/** Geometric cooling, floored so that the Metropolis rule never divides by zero. */
export function temperatureAt(initialTemperature: number, coolingRate: number, step: number): number {
  return Math.max(0.0001, initialTemperature * Math.pow(coolingRate, step));
}

/** Metropolis rule: downhill always, uphill with probability exp(-ΔE / T). */
export function metropolisProbability(deltaEnergy: number, temperature: number): number {
  return deltaEnergy <= 0 ? 1 : Math.exp(-deltaEnergy / temperature);
}

export function runAnnealing({
  landscape,
  initialTemperature,
  coolingRate,
  steps,
  seed,
  startX = 50,
}: {
  landscape: AnnealingLandscape;
  initialTemperature: number;
  coolingRate: number;
  steps: number;
  seed: number;
  startX?: number;
}): AnnealingPoint[] {
  const random = seededRandom(seed);
  let x = Math.max(0, Math.min(100, Math.round(startX)));
  let energy = landscape.energyAt(x);
  let bestX = x;
  let bestEnergy = energy;
  const trace: AnnealingPoint[] = [];

  for (let step = 0; step <= steps; step++) {
    const temperature = temperatureAt(initialTemperature, coolingRate, step);
    const direction = random() < 0.5 ? -1 : 1;
    const jump = random() < 0.12 ? 3 : 1;
    const candidateX = Math.max(0, Math.min(100, x + direction * jump));
    const candidateEnergy = landscape.energyAt(candidateX);
    const delta = candidateEnergy - energy;
    const acceptanceProbability = metropolisProbability(delta, temperature);
    const accepted = delta <= 0 || random() < acceptanceProbability;

    if (accepted) {
      x = candidateX;
      energy = candidateEnergy;
      if (energy < bestEnergy) {
        bestX = x;
        bestEnergy = energy;
      }
    }

    trace.push({
      step, x, energy, bestX, bestEnergy, temperature, accepted,
      deltaEnergy: delta, acceptanceProbability, candidateEnergy,
    });
  }

  return trace;
}

export interface GlobalBasin {
  /** Position of the lowest sampled energy. */
  minimumX: number;
  minimumEnergy: number;
  /** First and last position whose downhill path ends at the global minimum. */
  from: number;
  to: number;
}

/** The global minimum and the positions that lead to it by always going downhill. */
export function findGlobalBasin(landscape: AnnealingLandscape): GlobalBasin {
  const energies = sampleLandscape(landscape).map((point) => point.energy);
  let minimumX = 0;
  for (let x = 1; x < energies.length; x++) {
    if (energies[x] < energies[minimumX]) minimumX = x;
  }
  let from = minimumX;
  while (from > 0 && energies[from - 1] > energies[from]) from--;
  let to = minimumX;
  while (to < energies.length - 1 && energies[to + 1] > energies[to]) to++;
  // A ridge belongs to the side with the steeper descent.
  if (from > 0 && from < minimumX && energies[from - 1] <= energies[from + 1]) from++;
  if (to < energies.length - 1 && to > minimumX && energies[to + 1] <= energies[to - 1]) to--;
  return { minimumX, minimumEnergy: energies[minimumX], from, to };
}

export const ENSEMBLE_SIZE = 64;

export type EnsembleStart = "spread" | "trap";

export interface AnnealingEnsemble {
  walkers: number;
  steps: number;
  basin: GlobalBasin;
  /** Position of walker `w` after step `s`, at index `s * walkers + w`. */
  positions: Uint8Array;
  /** Walkers inside the global basin after each step. */
  basinCounts: Uint16Array;
  /** Average energy of all walkers after each step. */
  meanEnergies: Float64Array;
  /** Most walkers that ever share one position: a fixed histogram scale. */
  peakCount: number;
  /** Share of walkers that end in the global basin, 0..1. */
  successRate: number;
  /** Full record of walker 0, which runs on the given seed itself. */
  lead: AnnealingPoint[];
}

/** Scrambles seed and index, so neighbouring walkers do not draw similar numbers. */
function walkerSeed(seed: number, walker: number): number {
  if (walker === 0) return seed;
  let z = (seed + Math.imul(walker, 0x9e3779b9)) >>> 0;
  z = Math.imul(z ^ (z >>> 16), 0x21f0aaad);
  z = Math.imul(z ^ (z >>> 15), 0x735a2d97);
  return (z ^ (z >>> 15)) >>> 0;
}

/**
 * Independent annealing runs that share every setting except the random seed.
 * They never interact or resample, so the share that ends in the global basin
 * estimates the success probability of a single run.
 */
export function runEnsemble({
  landscape,
  initialTemperature,
  coolingRate,
  steps,
  seed,
  walkers = ENSEMBLE_SIZE,
  start = "spread",
}: {
  landscape: AnnealingLandscape;
  initialTemperature: number;
  coolingRate: number;
  steps: number;
  seed: number;
  walkers?: number;
  /** "spread": evenly over the landscape, walker 0 in the middle. "trap": all at `trapX`. */
  start?: EnsembleStart;
}): AnnealingEnsemble {
  const basin = findGlobalBasin(landscape);
  const positions = new Uint8Array((steps + 1) * walkers);
  const basinCounts = new Uint16Array(steps + 1);
  const meanEnergies = new Float64Array(steps + 1);
  let lead: AnnealingPoint[] = [];

  for (let walker = 0; walker < walkers; walker++) {
    // Walker 0 takes the middle; the others fill the range from left to right.
    const spreadX = walker === 0 ? 50 : ((walker - 0.5) / (walkers - 1)) * 100;
    const trace = runAnnealing({
      landscape,
      initialTemperature,
      coolingRate,
      steps,
      seed: walkerSeed(seed, walker),
      startX: start === "trap" ? landscape.trapX : spreadX,
    });
    if (walker === 0) lead = trace;
    for (let step = 0; step <= steps; step++) {
      const { x, energy } = trace[step];
      positions[step * walkers + walker] = x;
      meanEnergies[step] += energy / walkers;
      if (x >= basin.from && x <= basin.to) basinCounts[step]++;
    }
  }

  const counts = new Uint16Array(101);
  let peakCount = 0;
  for (let step = 0; step <= steps; step++) {
    counts.fill(0);
    for (let walker = 0; walker < walkers; walker++) {
      peakCount = Math.max(peakCount, ++counts[positions[step * walkers + walker]]);
    }
  }

  return {
    walkers,
    steps,
    basin,
    positions,
    basinCounts,
    meanEnergies,
    peakCount,
    successRate: basinCounts[steps] / walkers,
    lead,
  };
}
