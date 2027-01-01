import { describe, expect, it } from "vitest";
import { KERNEL_DATASETS, kernelAlignment, kernelMatrix, sortByClass, type KernelKind } from "./kernel.ts";

const OPTIONS = { gamma: 0.8, depth: 2 };
const KINDS: KernelKind[] = ["quantum", "rbf"];

describe.each(KERNEL_DATASETS)("kernels on $name", ({ generate }) => {
  const dataset = generate();

  it.each(KINDS)("%s is symmetric, within 0 to 1, and 1 on the diagonal", (kind) => {
    const matrix = kernelMatrix(dataset, kind, OPTIONS);
    matrix.forEach((row, i) => {
      expect(row[i]).toBeCloseTo(1, 10);
      row.forEach((value, j) => {
        expect(value).toBeCloseTo(matrix[j][i], 12);
        expect(value).toBeGreaterThanOrEqual(0);
        expect(value).toBeLessThanOrEqual(1 + 1e-12);
      });
    });
  });

  it("sorting by class groups the classes and leaves alignment unchanged", () => {
    const before = structuredClone(dataset);
    const sorted = sortByClass(dataset);
    expect(dataset).toEqual(before);
    expect(new Set(sorted)).toEqual(new Set(dataset));
    const labels = sorted.map((point) => point.label);
    expect(labels.lastIndexOf(0)).toBeLessThan(labels.indexOf(1));
    for (const kind of KINDS) {
      expect(kernelAlignment(kernelMatrix(sorted, kind, OPTIONS), sorted)).toBeCloseTo(
        kernelAlignment(kernelMatrix(dataset, kind, OPTIONS), dataset),
        10,
      );
    }
  });
});
