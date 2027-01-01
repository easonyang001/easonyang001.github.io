import { describe, expect, it } from "vitest";
import {
  ANNEALING_LANDSCAPES,
  ENSEMBLE_SIZE,
  findGlobalBasin,
  metropolisProbability,
  runAnnealing,
  runEnsemble,
  sampleLandscape,
  temperatureAt,
} from "./annealing.ts";

const [doubleWell, rugged, funnel] = ANNEALING_LANDSCAPES;
const settings = { landscape: doubleWell, initialTemperature: 2.5, coolingRate: 0.965, steps: 160, seed: 7 };

describe("Metropolis rule and cooling", () => {
  it("always accepts downhill and level moves", () => {
    expect(metropolisProbability(-3, 0.01)).toBe(1);
    expect(metropolisProbability(0, 0.01)).toBe(1);
  });

  it("accepts a climb of one T with probability 1/e, and less when colder", () => {
    expect(metropolisProbability(1.7, 1.7)).toBeCloseTo(Math.exp(-1), 12);
    expect(metropolisProbability(1, 2)).toBeGreaterThan(metropolisProbability(1, 0.5));
    expect(metropolisProbability(1, 0.0001)).toBeCloseTo(0, 12);
  });

  it("cools geometrically and never reaches zero", () => {
    expect(temperatureAt(2, 0.5, 0)).toBe(2);
    expect(temperatureAt(2, 0.5, 3)).toBe(0.25);
    expect(temperatureAt(2, 0.5, 1000)).toBeGreaterThan(0);
  });
});

describe("runAnnealing", () => {
  it("keeps the published trajectory for the default settings", () => {
    const trace = runAnnealing(settings);
    expect(trace).toHaveLength(161);
    expect(trace.reduce((sum, point) => sum + point.x, 0)).toBe(5981);
    expect(trace.filter((point) => point.accepted)).toHaveLength(119);
    expect(trace[160].x).toBe(31);
  });

  it("samples the Boltzmann distribution when the temperature is held", () => {
    const temperature = 0.5;
    const energies = sampleLandscape(funnel).map((point) => point.energy);
    const weights = energies.map((energy) => Math.exp(-energy / temperature));
    const total = weights.reduce((sum, weight) => sum + weight, 0);
    const expected = energies.reduce((sum, energy, x) => sum + (energy * weights[x]) / total, 0);

    const { meanEnergies } = runEnsemble({
      landscape: funnel, initialTemperature: temperature, coolingRate: 1, steps: 8000, seed: 3, walkers: 128,
    });
    const settled = meanEnergies.slice(3000);
    const measured = settled.reduce((sum, energy) => sum + energy, 0) / settled.length;
    expect(Math.abs(measured - expected)).toBeLessThan(0.05);
  });
});

describe("findGlobalBasin", () => {
  it.each(ANNEALING_LANDSCAPES)("matches steepest descent on $name", (landscape) => {
    const energies = sampleLandscape(landscape).map((point) => point.energy);
    const basin = findGlobalBasin(landscape);
    expect(basin.minimumEnergy).toBe(Math.min(...energies));
    const descend = (start: number) => {
      let x = start;
      for (;;) {
        let next = x;
        if (x > 0 && energies[x - 1] < energies[next]) next = x - 1;
        if (x < 100 && energies[x + 1] < energies[next]) next = x + 1;
        if (next === x) return x;
        x = next;
      }
    };
    energies.forEach((_energy, x) => {
      expect(descend(x) === basin.minimumX).toBe(x >= basin.from && x <= basin.to);
    });
    // The trap is a real local minimum outside the global basin.
    expect(descend(landscape.trapX)).toBe(landscape.trapX);
    expect(landscape.trapX).toBeLessThan(basin.from);
  });
});

describe("runEnsemble", () => {
  it("is reproducible for a seed and changes with it", () => {
    const first = runEnsemble(settings);
    expect(runEnsemble(settings)).toEqual(first);
    expect(runEnsemble({ ...settings, seed: 8 }).positions).not.toEqual(first.positions);
  });

  it("runs walker 0 on the seed itself, so it matches the single run", () => {
    const { lead, positions, walkers } = runEnsemble(settings);
    expect(lead).toEqual(runAnnealing(settings));
    expect(positions[160 * walkers]).toBe(lead[160].x);
  });

  it("reports counts, peak and success rate that agree with the positions", () => {
    for (const landscape of ANNEALING_LANDSCAPES) {
      const { basin, basinCounts, peakCount, positions, steps, successRate, walkers } = runEnsemble({
        ...settings, landscape,
      });
      expect(walkers).toBe(ENSEMBLE_SIZE);
      const landed = [...positions.slice(steps * walkers)];
      const inside = landed.filter((x) => x >= basin.from && x <= basin.to).length;
      expect(basinCounts[steps]).toBe(inside);
      expect(successRate).toBe(inside / walkers);
      expect(successRate).toBeGreaterThanOrEqual(0);
      expect(successRate).toBeLessThanOrEqual(1);
      const largestPile = Math.max(...landed.map((x) => landed.filter((other) => other === x).length));
      expect(peakCount).toBeGreaterThanOrEqual(largestPile);
      expect(peakCount).toBeLessThanOrEqual(walkers);
    }
  });

  it("lowers the average energy while cooling, on every landscape", () => {
    for (const landscape of ANNEALING_LANDSCAPES) {
      const { meanEnergies } = runEnsemble({ ...settings, landscape });
      const average = (from: number) => meanEnergies.slice(from, from + 40).reduce((a, b) => a + b, 0) / 40;
      expect(average(120)).toBeLessThan(average(60));
      expect(average(60)).toBeLessThan(average(0));
    }
  });

  it("stays trapped when frozen, and escapes more often when hot and cooled slowly", () => {
    for (const landscape of [doubleWell, rugged, funnel]) {
      const rate = (initialTemperature: number, coolingRate: number) =>
        runEnsemble({
          landscape, initialTemperature, coolingRate, steps: 320, seed: 7, start: "trap", walkers: 512,
        }).successRate;
      expect(rate(0.2, 0.965)).toBeLessThan(0.02);
      expect(rate(3, 0.99)).toBeGreaterThan(rate(3, 0.9) + 0.05);
    }
  });

  it("does not give neighbouring walkers the same first moves", () => {
    const { positions, walkers } = runEnsemble({ ...settings, start: "trap", initialTemperature: 8 });
    expect(new Set(positions.slice(0, walkers)).size).toBeGreaterThan(2);
  });
});
