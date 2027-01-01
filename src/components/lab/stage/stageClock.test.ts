import { describe, expect, it, vi } from "vitest";
import { createStageClock, MAX_FRAME_MS, type FrameScheduler } from "./stageClock.ts";

function fakeScheduler() {
  let nextHandle = 1;
  const pending = new Map<number, (timestamp: number) => void>();
  const request = vi.fn((callback: (timestamp: number) => void) => {
    pending.set(nextHandle, callback);
    return nextHandle++;
  });
  const scheduler: FrameScheduler = { request, cancel: (handle) => void pending.delete(handle) };
  const frame = (timestamp: number) => {
    const callbacks = [...pending.values()];
    pending.clear();
    callbacks.forEach((callback) => callback(timestamp));
  };
  return { scheduler, request, pending, frame };
}

const setup = (options: { reducedMotion?: boolean; duration?: number; stepMs?: number } = {}) => {
  const frames = fakeScheduler();
  const clock = createStageClock({
    duration: 200,
    stepMs: 50,
    ...options,
    scheduler: frames.scheduler,
  });
  return { clock, ...frames };
};

describe("createStageClock", () => {
  it("stays idle until asked to play", () => {
    const { clock, request } = setup();
    expect(clock.getSnapshot()).toEqual({ time: 0, progress: 0, stepIndex: 0, status: "idle" });
    expect(request).not.toHaveBeenCalled();
  });

  it("plays with frame time, then holds the last frame and stops", () => {
    const { clock, frame, pending } = setup();
    clock.play();
    frame(1000);
    expect(clock.getSnapshot().time).toBe(0);
    frame(1060);
    expect(clock.getSnapshot()).toEqual({ time: 60, progress: 0.3, stepIndex: 1, status: "playing" });
    frame(1140);
    frame(1230);
    expect(clock.getSnapshot()).toEqual({ time: 200, progress: 1, stepIndex: 4, status: "ended" });
    expect(pending.size).toBe(0);
  });

  it("requests one frame at a time even if play is called twice", () => {
    const { clock, pending } = setup();
    clock.play();
    clock.play();
    expect(pending.size).toBe(1);
  });

  it("pauses and resumes without counting the time in between", () => {
    const { clock, frame, pending } = setup();
    clock.play();
    frame(0);
    frame(40);
    clock.pause();
    expect(clock.getSnapshot().status).toBe("paused");
    expect(pending.size).toBe(0);
    clock.play();
    frame(90_000);
    expect(clock.getSnapshot().time).toBe(40);
    frame(90_020);
    expect(clock.getSnapshot().time).toBe(60);
  });

  it("caps a single long frame", () => {
    const { clock, frame } = setup({ duration: 1000 });
    clock.play();
    frame(0);
    frame(5000);
    expect(clock.getSnapshot().time).toBe(MAX_FRAME_MS);
  });

  it("steps to the next boundary, pausing playback, and stops at the end", () => {
    const { clock, frame, pending } = setup();
    clock.play();
    frame(0);
    frame(70);
    clock.step();
    expect(clock.getSnapshot()).toMatchObject({ time: 100, stepIndex: 2, status: "paused" });
    expect(pending.size).toBe(0);
    clock.step();
    clock.step();
    expect(clock.getSnapshot()).toMatchObject({ time: 200, status: "ended" });
    const listener = vi.fn();
    clock.subscribe(listener);
    clock.step();
    expect(listener).not.toHaveBeenCalled();
  });

  it("does not drift when stepping by a fraction", () => {
    const { clock } = setup({ duration: 1, stepMs: 0.1 });
    for (let i = 1; i <= 9; i++) {
      clock.step();
      expect(clock.getSnapshot().stepIndex).toBe(i);
    }
    clock.step();
    expect(clock.getSnapshot()).toMatchObject({ progress: 1, status: "ended" });
  });

  it("runs again from the start after the end, and resets to idle", () => {
    const { clock } = setup();
    clock.finish();
    clock.play();
    expect(clock.getSnapshot()).toMatchObject({ time: 0, status: "playing" });
    clock.reset();
    expect(clock.getSnapshot()).toMatchObject({ time: 0, status: "idle" });
  });

  it("requests no frames while suspended and continues without a jump", () => {
    const { clock, frame, pending } = setup();
    clock.play();
    frame(0);
    frame(30);
    clock.setSuspended(true);
    expect(pending.size).toBe(0);
    expect(clock.getSnapshot().status).toBe("playing");
    clock.setSuspended(false);
    frame(60_000);
    expect(clock.getSnapshot().time).toBe(30);
    clock.pause();
    clock.setSuspended(true);
    clock.play();
    expect(pending.size).toBe(0);
  });

  it("keeps its place when the timing changes", () => {
    const { clock } = setup();
    clock.step();
    clock.configure({ duration: 400, stepMs: 25 });
    expect(clock.getSnapshot()).toEqual({ time: 50, progress: 0.125, stepIndex: 2, status: "paused" });
    clock.finish();
    clock.configure({ duration: 800, stepMs: 25 });
    expect(clock.getSnapshot()).toMatchObject({ time: 800, status: "ended" });
  });

  it("rejects endless or empty runs", () => {
    expect(() => setup({ duration: Infinity })).toThrow(RangeError);
    expect(() => setup({ stepMs: 0 })).toThrow(RangeError);
  });

  it("seeks to a clamped time, stops playing, and treats the end as ended", () => {
    const { clock, pending } = setup();
    clock.play();
    clock.seek(75);
    expect(clock.getSnapshot()).toMatchObject({ time: 75, stepIndex: 1, status: "paused" });
    expect(pending.size).toBe(0);
    clock.seek(-5);
    expect(clock.getSnapshot()).toMatchObject({ time: 0, status: "paused" });
    clock.seek(900);
    expect(clock.getSnapshot()).toMatchObject({ time: 200, status: "ended" });
  });

  describe("reduced motion", () => {
    it("starts on the final state and never requests a frame", () => {
      const { clock, request } = setup({ reducedMotion: true });
      expect(clock.getSnapshot()).toMatchObject({ time: 200, status: "ended" });
      clock.play();
      expect(clock.getSnapshot()).toMatchObject({ time: 50, status: "paused" });
      clock.play();
      expect(clock.getSnapshot()).toMatchObject({ time: 100, status: "paused" });
      clock.step();
      clock.play();
      expect(clock.getSnapshot()).toMatchObject({ time: 200, status: "ended" });
      clock.setSuspended(true);
      clock.setSuspended(false);
      expect(request).not.toHaveBeenCalled();
    });

    it("ends a running animation when switched on, but leaves a paused frame", () => {
      const running = setup();
      running.clock.play();
      running.clock.setReducedMotion(true);
      expect(running.clock.getSnapshot().status).toBe("ended");
      expect(running.pending.size).toBe(0);

      const paused = setup();
      paused.clock.step();
      paused.clock.setReducedMotion(true);
      expect(paused.clock.getSnapshot()).toMatchObject({ time: 50, status: "paused" });
    });
  });
});
