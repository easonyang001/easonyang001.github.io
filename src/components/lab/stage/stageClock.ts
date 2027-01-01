/**
 * Framework-free clock behind `useStageClock`.
 *
 * Every run is finite: it starts only when `play()` or `step()` is called and
 * holds its last frame. Under reduced motion no animation frame is ever
 * requested — the clock rests on the final state and `play()` advances one step.
 */

export type StageClockStatus = "idle" | "playing" | "paused" | "ended";

export interface StageClockSnapshot {
  /** Elapsed run time in ms, 0..duration. */
  time: number;
  /** time / duration, 0..1. */
  progress: number;
  /** Number of whole steps completed. */
  stepIndex: number;
  status: StageClockStatus;
}

export interface StageClockTiming {
  /** Length of the run in ms. Must be finite and positive. */
  duration: number;
  /** How far one step moves, in ms. Must be finite and positive. */
  stepMs: number;
}

export interface FrameScheduler {
  request: (callback: (timestamp: number) => void) => number;
  cancel: (handle: number) => void;
}

export interface StageClockOptions extends StageClockTiming {
  reducedMotion?: boolean;
  scheduler?: FrameScheduler;
}

export interface StageClock {
  getSnapshot: () => StageClockSnapshot;
  subscribe: (listener: () => void) => () => void;
  /** Start or resume. At the end, runs again from 0. Reduced motion: one step. */
  play: () => void;
  pause: () => void;
  /** Pause and move to the next step boundary. No-op at the end. */
  step: () => void;
  /** Back to time 0, idle. */
  reset: () => void;
  /** Jump to the final state. */
  finish: () => void;
  /** Pause at `time` (scrubbing). The end counts as ended. */
  seek: (time: number) => void;
  /** Stop requesting frames without losing the "playing" status (offscreen, hidden tab). */
  setSuspended: (suspended: boolean) => void;
  setReducedMotion: (reducedMotion: boolean) => void;
  configure: (timing: StageClockTiming) => void;
}

/** Longest time one frame may add, so a stalled tab does not skip the run. */
export const MAX_FRAME_MS = 100;

const browserScheduler: FrameScheduler = {
  request: (callback) => requestAnimationFrame(callback),
  cancel: (handle) => cancelAnimationFrame(handle),
};

const completedSteps = (time: number, stepMs: number) => Math.floor(time / stepMs + 1e-9);

function assertTiming({ duration, stepMs }: StageClockTiming) {
  if (!(Number.isFinite(duration) && duration > 0)) {
    throw new RangeError(`Stage clock duration must be finite and positive, got ${duration}`);
  }
  if (!(Number.isFinite(stepMs) && stepMs > 0)) {
    throw new RangeError(`Stage clock stepMs must be finite and positive, got ${stepMs}`);
  }
}

export function createStageClock(options: StageClockOptions): StageClock {
  assertTiming(options);
  const scheduler = options.scheduler ?? browserScheduler;
  let { duration, stepMs } = options;
  let reducedMotion = options.reducedMotion ?? false;
  let suspended = false;
  let handle: number | null = null;
  let lastTimestamp: number | null = null;

  const makeSnapshot = (time: number, status: StageClockStatus): StageClockSnapshot => ({
    time,
    progress: time / duration,
    stepIndex: completedSteps(time, stepMs),
    status,
  });

  let snapshot = reducedMotion ? makeSnapshot(duration, "ended") : makeSnapshot(0, "idle");
  const listeners = new Set<() => void>();

  const stopFrames = () => {
    if (handle !== null) scheduler.cancel(handle);
    handle = null;
    lastTimestamp = null;
  };

  const startFrames = () => {
    if (handle === null && !suspended && !reducedMotion && snapshot.status === "playing") {
      handle = scheduler.request(tick);
    }
  };

  /** Move to `time`; reaching the end always means "ended". */
  const commit = (time: number, status: StageClockStatus) => {
    snapshot = time >= duration ? makeSnapshot(duration, "ended") : makeSnapshot(time, status);
    if (snapshot.status !== "playing") stopFrames();
    listeners.forEach((listener) => listener());
  };

  function tick(timestamp: number) {
    handle = null;
    const delta =
      lastTimestamp === null ? 0 : Math.min(Math.max(timestamp - lastTimestamp, 0), MAX_FRAME_MS);
    lastTimestamp = timestamp;
    if (delta > 0) commit(snapshot.time + delta, "playing");
    startFrames();
  }

  const stepFrom = (time: number) => commit((completedSteps(time, stepMs) + 1) * stepMs, "paused");

  return {
    getSnapshot: () => snapshot,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    play: () => {
      if (snapshot.status === "playing") return;
      const from = snapshot.status === "ended" ? 0 : snapshot.time;
      if (reducedMotion) {
        stepFrom(from);
        return;
      }
      commit(from, "playing");
      startFrames();
    },
    pause: () => {
      if (snapshot.status === "playing") commit(snapshot.time, "paused");
    },
    step: () => {
      if (snapshot.status !== "ended") stepFrom(snapshot.time);
    },
    reset: () => commit(0, "idle"),
    finish: () => commit(duration, "ended"),
    seek: (time) => commit(Math.min(Math.max(time, 0), duration), "paused"),
    setSuspended: (next) => {
      suspended = next;
      if (suspended) stopFrames();
      else startFrames();
    },
    setReducedMotion: (next) => {
      if (next === reducedMotion) return;
      reducedMotion = next;
      // Turned on mid-run or before a run: show the result. A paused frame stays put.
      if (reducedMotion && (snapshot.status === "playing" || snapshot.status === "idle")) {
        commit(duration, "ended");
      }
    },
    configure: (timing) => {
      if (timing.duration === duration && timing.stepMs === stepMs) return;
      assertTiming(timing);
      ({ duration, stepMs } = timing);
      commit(snapshot.status === "ended" ? duration : snapshot.time, snapshot.status);
    },
  };
}
