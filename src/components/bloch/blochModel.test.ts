import { describe, expect, it } from "vitest";
import { HOME_VIEW, NAMED_STATES, makeTurn, projectPoint, trailSegments } from "./blochModel.ts";
import { anglesToVector } from "../../lib/quantum/bloch.ts";

describe("projectPoint", () => {
  it("is a rotation: it keeps length and right-handedness", () => {
    for (const state of NAMED_STATES) {
      const { x, y, depth } = projectPoint(anglesToVector(state));
      expect(Math.hypot(x, y, depth)).toBeCloseTo(1);
    }
    const [a, b, c] = ([[1, 0, 0], [0, 1, 0], [0, 0, 1]] as const).map(projectPoint);
    const det =
      a.x * (b.y * c.depth - b.depth * c.y) -
      a.y * (b.x * c.depth - b.depth * c.x) +
      a.depth * (b.x * c.y - b.y * c.x);
    expect(det).toBeCloseTo(1);
  });

  it("looks along the home view with |0⟩ straight up", () => {
    const eye = projectPoint(HOME_VIEW);
    expect(eye.x).toBeCloseTo(0);
    expect(eye.y).toBeCloseTo(0);
    expect(eye.depth).toBeGreaterThan(0);
    const north = projectPoint([0, 0, 1]);
    expect(north.x).toBeCloseTo(0);
    expect(north.y).toBeGreaterThan(0);
  });

  it("puts +X and +Y on the near side, left and right", () => {
    const x = projectPoint([1, 0, 0]);
    const y = projectPoint([0, 1, 0]);
    expect(x.x).toBeLessThan(0);
    expect(y.x).toBeGreaterThan(0);
    expect(Math.min(x.depth, y.depth)).toBeGreaterThan(0);
  });

  it("projects an X turn from |0⟩ over the -Y side", () => {
    const [segment] = trailSegments([makeTurn(1, "X", { theta: 0, phi: 0 }, 0)]);
    const middle = projectPoint(segment.points[segment.points.length / 2 - 0.5]);
    const minusY = projectPoint([0, -1, 0]);
    expect(middle.x).toBeCloseTo(minusY.x);
    expect(middle.y).toBeCloseTo(minusY.y);
  });
});
