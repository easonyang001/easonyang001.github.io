import { describe, expect, it, vi } from "vitest";
import { canvasPixels, clampDpr } from "./stageSize.ts";
import { decideWebGLGate, detectWebGL } from "./webglSupport.ts";

const canvasWith = (getContext: () => unknown) => () =>
  ({ getContext }) as unknown as HTMLCanvasElement;

describe("stage size", () => {
  it("caps the DPR at 2 and survives bad values", () => {
    expect([1, 1.5, 3].map((dpr) => clampDpr(dpr))).toEqual([1, 1.5, 2]);
    expect([undefined, 0, NaN, -1].map((dpr) => clampDpr(dpr))).toEqual([1, 1, 1, 1]);
  });

  it("rounds the backing store and never returns 0", () => {
    expect(canvasPixels(333.3, 0, 1.5)).toEqual({ width: 500, height: 1 });
  });
});

describe("decideWebGLGate", () => {
  const ok = { webgl: true, reducedMotion: false };

  it("shows the scene only when everything allows it", () => {
    expect(decideWebGLGate(ok)).toEqual({ show: "scene", reason: "ready" });
  });

  it.each([
    [{ ...ok, webgl: null }, "checking"],
    [{ ...ok, webgl: false }, "no-webgl"],
    [{ ...ok, reducedMotion: true }, "reduced-motion"],
    [{ ...ok, webgl: null, reducedMotion: true }, "reduced-motion"],
    [{ ...ok, contextLost: true }, "context-lost"],
    [{ ...ok, sceneFailed: true }, "scene-error"],
    [{ webgl: false, reducedMotion: true, allowReducedMotion: true }, "no-webgl"],
  ] as const)("falls back for %o", (input, reason) => {
    expect(decideWebGLGate(input)).toEqual({ show: "fallback", reason });
  });

  it("lets a still scene through under reduced motion when allowed", () => {
    expect(decideWebGLGate({ ...ok, reducedMotion: true, allowReducedMotion: true }).show).toBe(
      "scene",
    );
  });
});

describe("detectWebGL", () => {
  it("accepts WebGL 2 and releases the probe context", () => {
    const loseContext = vi.fn();
    const getContext = vi.fn(() => ({ getExtension: () => ({ loseContext }) }));
    expect(detectWebGL(canvasWith(getContext))).toBe(true);
    expect(getContext).toHaveBeenCalledWith("webgl2");
    expect(loseContext).toHaveBeenCalledOnce();
  });

  it("reports false when there is no context or the browser throws", () => {
    expect(detectWebGL(canvasWith(() => null))).toBe(false);
    expect(
      detectWebGL(
        canvasWith(() => {
          throw new Error("blocked");
        }),
      ),
    ).toBe(false);
  });
});
