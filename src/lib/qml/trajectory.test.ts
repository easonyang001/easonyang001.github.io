import { describe, expect, it } from "vitest";
import { datasetAccuracy, datasetLoss, predict } from "./cost.ts";
import { DATASETS, linearlySeparableDataset } from "./datasets.ts";
import { initWeights, trainStep } from "./train.ts";
import { contourSegments, createPredictor, predictionGrid, trainTrajectory } from "./trajectory.ts";

describe("createPredictor", () => {
  it("matches a full simulation for every depth", () => {
    for (const layers of [1, 2, 3, 4]) {
      const weights = initWeights(layers, 10 + layers);
      const fast = createPredictor(weights, layers);
      for (const x0 of [0, 0.17, 0.5, 0.83, 1]) {
        for (const x1 of [0, 0.31, 0.5, 0.96, 1]) {
          expect(fast(x0, x1)).toBeCloseTo(predict([x0, x1], weights, layers), 12);
        }
      }
    }
  });
});

describe("trainTrajectory", () => {
  const options = { layers: 2, learningRate: 0.5, seed: 42 };

  it("follows trainStep epoch by epoch, with the same loss and accuracy", () => {
    for (const { generate } of DATASETS) {
      const dataset = generate();
      const run = trainTrajectory({ ...options, dataset, epochs: 6 });
      let weights = initWeights(options.layers, options.seed);
      for (let epoch = 0; epoch <= 6; epoch++) {
        if (epoch > 0) weights = trainStep(dataset, weights, options.layers, options.learningRate);
        run.weights[epoch].forEach((weight, i) => expect(weight).toBeCloseTo(weights[i], 9));
        expect(run.losses[epoch]).toBeCloseTo(datasetLoss(dataset, weights, options.layers), 9);
        expect(run.accuracies[epoch]).toBe(datasetAccuracy(dataset, weights, options.layers));
      }
    }
  });

  it("is deterministic for a seed, and a shorter run is a prefix of a longer one", () => {
    const dataset = linearlySeparableDataset();
    const long = trainTrajectory({ ...options, dataset, epochs: 20 });
    const short = trainTrajectory({ ...options, dataset, epochs: 8 });
    expect(long.weights).toHaveLength(21);
    expect(trainTrajectory({ ...options, dataset, epochs: 20 })).toEqual(long);
    expect(short.weights).toEqual(long.weights.slice(0, 9));
    expect(trainTrajectory({ ...options, dataset, epochs: 8, seed: 43 }).weights).not.toEqual(short.weights);
  });
});

describe("predictionGrid", () => {
  it("puts x1 = 1 in the top row", () => {
    const weights = initWeights(2, 5);
    const grid = predictionGrid(weights, 2, 5);
    expect(grid[0]).toBeCloseTo(predict([0, 1], weights, 2), 6);
    expect(grid[4]).toBeCloseTo(predict([1, 1], weights, 2), 6);
    expect(grid[20]).toBeCloseTo(predict([0, 0], weights, 2), 6);
  });
});

describe("contourSegments", () => {
  it("interpolates a straight crossing", () => {
    expect(contourSegments(Float32Array.from([0, 1, 0, 1]), 2, 0.25)).toEqual([0.25, 0, 0.25, 1]);
  });

  it("returns nothing when the level is not crossed", () => {
    expect(contourSegments(new Float32Array(9).fill(0.2), 3, 0.5)).toEqual([]);
  });

  it("splits a saddle by its centre value", () => {
    const highDiagonal = contourSegments(Float32Array.from([1, 0, 0, 1]), 2, 0.4);
    const lowCentre = contourSegments(Float32Array.from([1, 0, 0, 1]), 2, 0.6);
    // Centre 0.5 ≥ 0.4 joins the high corners, so the low ones are cut off.
    expect(highDiagonal.map((v) => +v.toFixed(3))).toEqual([0.6, 0, 1, 0.4, 0.4, 1, 0, 0.6]);
    expect(lowCentre.map((v) => +v.toFixed(3))).toEqual([0, 0.4, 0.4, 0, 1, 0.6, 0.6, 1]);
  });
});
