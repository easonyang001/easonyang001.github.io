import { describe, expect, it } from "vitest";
import {
  ANNEALING_NARRATIVE,
  BARREN_NARRATIVE,
  BLOCH_NARRATIVE,
  CIRCUIT_NARRATIVE,
  KERNEL_NARRATIVE,
  QUBO_NARRATIVE,
  VQC_NARRATIVE,
  VQE_NARRATIVE,
} from "./LabNarrative.tsx";
import { twoMoonsDataset } from "../lib/qml/datasets.ts";
import { trainTrajectory } from "../lib/qml/trajectory.ts";
import { KERNEL_DATASETS, kernelAlignment, kernelMatrix } from "../lib/qml/kernel.ts";

const LABS = [
  BLOCH_NARRATIVE,
  CIRCUIT_NARRATIVE,
  VQC_NARRATIVE,
  VQE_NARRATIVE,
  QUBO_NARRATIVE,
  ANNEALING_NARRATIVE,
  KERNEL_NARRATIVE,
  BARREN_NARRATIVE,
];

describe("interactive Lab learning experience", () => {
  it("gives every published Lab a complete guided experience", () => {
    for (const lab of LABS) {
      expect(lab.labSlug).toBeTruthy();
      expect(lab.mission?.steps.length).toBeGreaterThanOrEqual(4);
      expect(lab.mission?.conclusion.takeaway).toBeTruthy();
      expect(lab.mission?.conclusion.nextLabHref).toMatch(/^\/lab\//);
      expect(lab.modelScope).toBeTruthy();
      expect(lab.definitions?.length).toBeGreaterThanOrEqual(3);
      expect(lab.researchNotes?.length).toBeGreaterThanOrEqual(2);
      expect(lab.screenReaderSummary).toBeTypeOf("function");
    }
  });

  it("uses unique Lab and mission identifiers", () => {
    expect(new Set(LABS.map((lab) => lab.labSlug)).size).toBe(LABS.length);
    for (const lab of LABS) {
      const ids = lab.mission?.steps.map((step) => step.id) ?? [];
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it("evaluates Bloch evidence from actual state values", () => {
    const steps = BLOCH_NARRATIVE.mission?.steps ?? [];
    expect(steps[0].completion({ p0: 1, p1: 0 })).toBe(true);
    expect(steps[1].completion({ p0: 0.5 })).toBe(true);
    expect(steps[2].completion({ p0: 0.5, phi: Math.PI / 2 })).toBe(true);
    expect(steps[3].completion({ p1: 1 })).toBe(true);
  });

  it("reaches the VQC accuracy challenge with the guided settings, not the default depth", () => {
    const step = VQC_NARRATIVE.mission!.steps.find(({ id }) => id === "accuracy")!;
    const accuracyAt80 = (layers: number) =>
      trainTrajectory({ dataset: twoMoonsDataset(), layers, learningRate: 0.2, seed: 42, epochs: 80 }).accuracies[80];
    expect(step.completion({ accuracy: accuracyAt80(3) })).toBe(true);
    expect(step.completion({ accuracy: accuracyAt80(2) })).toBe(false);
  });

  it("reaches the kernel alignment challenge with the hinted settings, not the default depth", () => {
    const step = KERNEL_NARRATIVE.mission!.steps.find(({ id }) => id === "alignment")!;
    const dataset = KERNEL_DATASETS.find(({ slug }) => slug === "linear")!.generate();
    const alignmentAt = (depth: number) =>
      kernelAlignment(kernelMatrix(dataset, "quantum", { gamma: 0.8, depth }), dataset);
    expect(step.completion({ alignment: alignmentAt(5) })).toBe(true);
    expect(step.completion({ alignment: alignmentAt(2) })).toBe(false);
  });
});
