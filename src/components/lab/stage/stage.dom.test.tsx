// @vitest-environment jsdom
import { act, lazy, StrictMode, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import LabStage, { type StageFrame } from "./LabStage.tsx";
import { useStageClock, useStageClockController, type StageClockHandle } from "./useStageClock.ts";
import WebGLGate from "./WebGLGate.tsx";

let root: Root;
let host: HTMLDivElement;
let setReducedMotion: (matches: boolean) => void;
let getContext: ReturnType<typeof vi.fn>;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  let matches = false;
  const listeners = new Set<() => void>();
  setReducedMotion = (next) => {
    matches = next;
    listeners.forEach((listener) => listener());
  };
  vi.stubGlobal("matchMedia", () => ({
    get matches() {
      return matches;
    },
    addEventListener: (_: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
  }));
  getContext = vi.fn(() => null);
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(getContext as never);
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const render = (node: ReactNode) => act(async () => root.render(<StrictMode>{node}</StrictMode>));

describe("WebGLGate", () => {
  const supportWebGL = () => getContext.mockReturnValue({ getExtension: () => null });
  const lazyScene = (Scene: () => ReactNode = () => <canvas data-scene />) => {
    const load = vi.fn(async () => ({ default: Scene }));
    return { load, Scene: lazy(load) };
  };
  const reason = () => host.querySelector("[data-webgl-gate]")?.getAttribute("data-webgl-gate");

  it("shows the scene when WebGL works", async () => {
    supportWebGL();
    const { load, Scene } = lazyScene();
    await render(<WebGLGate fallback="2D version"><Scene /></WebGLGate>);
    expect(load).toHaveBeenCalledOnce();
    expect(host.querySelector("[data-scene]")).not.toBeNull();
    expect(host.textContent).toBe("");
  });

  it("falls back without loading the scene when WebGL is unavailable", async () => {
    const { load, Scene } = lazyScene();
    await render(<WebGLGate fallback="2D version"><Scene /></WebGLGate>);
    expect(host.textContent).toBe("2D version");
    expect(reason()).toBe("no-webgl");
    expect(load).not.toHaveBeenCalled();
  });

  it("falls back under reduced motion without loading or even probing", async () => {
    supportWebGL();
    setReducedMotion(true);
    const { load, Scene } = lazyScene();
    await render(<WebGLGate fallback="2D version"><Scene /></WebGLGate>);
    expect(host.textContent).toBe("2D version");
    expect(reason()).toBe("reduced-motion");
    expect(load).not.toHaveBeenCalled();
    expect(getContext).not.toHaveBeenCalled();

    await act(async () => setReducedMotion(false));
    expect(host.querySelector("[data-scene]")).not.toBeNull();
  });

  it("falls back when the scene throws", async () => {
    const silence = new AbortController();
    supportWebGL();
    vi.spyOn(console, "error").mockImplementation(() => {});
    // React rethrows to window in development; keep jsdom from printing it.
    window.addEventListener("error", (event) => event.preventDefault(), { signal: silence.signal });
    const { Scene } = lazyScene(() => {
      throw new Error("shader");
    });
    await render(<WebGLGate fallback="2D version"><Scene /></WebGLGate>);
    expect(host.textContent).toBe("2D version");
    expect(reason()).toBe("scene-error");
    silence.abort();
  });

  it("falls back only if a lost context is not restored", async () => {
    supportWebGL();
    const { Scene } = lazyScene();
    await render(<WebGLGate fallback="2D version"><Scene /></WebGLGate>);
    vi.useFakeTimers();
    const canvas = host.querySelector("[data-scene]")!;
    canvas.dispatchEvent(new Event("webglcontextlost"));
    canvas.dispatchEvent(new Event("webglcontextrestored"));
    act(() => void vi.advanceTimersByTime(5000));
    expect(reason()).toBe("ready");
    canvas.dispatchEvent(new Event("webglcontextlost"));
    act(() => void vi.advanceTimersByTime(5000));
    expect(reason()).toBe("context-lost");
    expect(host.textContent).toBe("2D version");
  });
});

describe("useStageClock", () => {
  let handle: StageClockHandle;
  function Probe() {
    handle = useStageClock({ duration: 200, stepMs: 50 });
    return null;
  }

  it("does not start rAF under reduced motion", async () => {
    const request = vi.fn(() => 1);
    vi.stubGlobal("requestAnimationFrame", request);
    setReducedMotion(true);
    await render(<Probe />);
    expect(handle).toMatchObject({ reducedMotion: true, status: "ended", time: 200 });
    act(() => handle.play());
    expect(handle).toMatchObject({ status: "paused", time: 50 });
    expect(request).not.toHaveBeenCalled();
  });

  it("requests a frame on play and cancels it on unmount", async () => {
    const cancel = vi.fn();
    vi.stubGlobal("requestAnimationFrame", vi.fn(() => 7));
    vi.stubGlobal("cancelAnimationFrame", cancel);
    await render(<Probe />);
    expect(requestAnimationFrame).not.toHaveBeenCalled();
    act(() => handle.play());
    expect(requestAnimationFrame).toHaveBeenCalledOnce();
    await render(null);
    expect(cancel).toHaveBeenCalledWith(7);
  });
});

describe("LabStage", () => {
  let intersect: (isIntersecting: boolean) => void;

  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(300);
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(200);
    vi.stubGlobal("devicePixelRatio", 3);
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
          intersect = (isIntersecting) => callback([{ isIntersecting }]);
        }
        observe() {}
        disconnect() {}
      },
    );
  });

  it("sizes the canvas with a capped DPR and draws in CSS pixels", async () => {
    const context = { setTransform: vi.fn(), clearRect: vi.fn(), save: vi.fn(), restore: vi.fn() };
    getContext.mockReturnValue(context);
    const draw = vi.fn((_: CanvasRenderingContext2D, _frame: StageFrame) => {});
    await render(<LabStage label="Energy" description="E = 1" draw={draw} />);
    const canvas = host.querySelector("canvas")!;
    expect([canvas.width, canvas.height]).toEqual([600, 400]);
    expect(context.setTransform).toHaveBeenLastCalledWith(2, 0, 0, 2, 0, 0);
    expect(draw.mock.lastCall?.[1]).toMatchObject({ width: 300, height: 200, dpr: 2 });
  });

  it("repaints on clock changes without rendering the tool", async () => {
    getContext.mockReturnValue({ setTransform: vi.fn(), clearRect: vi.fn(), save: vi.fn(), restore: vi.fn() });
    const draw = vi.fn();
    let renders = 0;
    let clock!: ReturnType<typeof useStageClockController>["clock"];
    function Tool() {
      renders += 1;
      ({ clock } = useStageClockController({ duration: 200, stepMs: 50 }));
      return <LabStage label="Energy" description="E = 1" draw={draw} clock={clock} />;
    }
    await render(<Tool />);
    const before = { renders, draws: draw.mock.calls.length };
    act(() => clock.seek(100));
    expect(draw).toHaveBeenCalledTimes(before.draws + 1);
    expect(renders).toBe(before.renders);
    act(() => intersect(false));
    act(() => clock.seek(150));
    expect(draw).toHaveBeenCalledTimes(before.draws + 1);
  });

  it("suspends the clock offscreen and resumes it in view", async () => {
    vi.stubGlobal("requestAnimationFrame", vi.fn(() => 3));
    const cancel = vi.fn();
    vi.stubGlobal("cancelAnimationFrame", cancel);
    let handle!: StageClockHandle;
    function Tool() {
      handle = useStageClock({ duration: 200, stepMs: 50 });
      return <LabStage label="Energy" description="E = 1" clock={handle.clock} />;
    }
    await render(<Tool />);
    act(() => handle.play());
    act(() => intersect(false));
    expect(cancel).toHaveBeenCalledWith(3);
    expect(handle.status).toBe("playing");
    act(() => intersect(true));
    expect(requestAnimationFrame).toHaveBeenCalledTimes(2);
  });

  it("exposes a label and a text alternative that updates once it settles", async () => {
    vi.useFakeTimers();
    await render(<LabStage label="Energy" description="E = 1" />);
    expect(host.querySelector("figure")?.getAttribute("aria-label")).toBe("Energy");
    const caption = host.querySelector("figcaption")!;
    await render(<LabStage label="Energy" description="E = 2" />);
    expect(caption.textContent).toBe("E = 1");
    act(() => void vi.advanceTimersByTime(600));
    expect(caption.textContent).toBe("E = 2");
  });

  it("warns in development when the text alternative is empty", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    await render(<LabStage label="Energy" description=" " />);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('LabStage "Energy"'));
  });
});
