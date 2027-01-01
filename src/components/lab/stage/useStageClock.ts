import { useEffect, useLayoutEffect, useMemo, useState, useSyncExternalStore } from "react";
import {
  createStageClock,
  type StageClock,
  type StageClockSnapshot,
  type StageClockTiming,
} from "./stageClock.ts";
import { usePrefersReducedMotion } from "./usePrefersReducedMotion.ts";

export interface StageClockHandle extends StageClockSnapshot {
  /** When true the run button should read "Step": `play()` advances one step. */
  reducedMotion: boolean;
  play: () => void;
  pause: () => void;
  step: () => void;
  reset: () => void;
  finish: () => void;
  /** Stable controller; pass to `<LabStage clock={…}>` so it stops offscreen. */
  clock: StageClock;
}

/**
 * The clock alone, without re-rendering the caller on every frame. For pages
 * that draw through `<LabStage draw clock>` and read the clock where needed.
 */
export function useStageClockController({ duration, stepMs }: StageClockTiming) {
  const reducedMotion = usePrefersReducedMotion();
  const [clock] = useState(() => createStageClock({ duration, stepMs, reducedMotion }));

  useLayoutEffect(() => clock.configure({ duration, stepMs }), [clock, duration, stepMs]);
  useLayoutEffect(() => clock.setReducedMotion(reducedMotion), [clock, reducedMotion]);
  useEffect(() => () => clock.pause(), [clock]);

  return { clock, reducedMotion };
}

/** Shared play / pause / step clock for Lab stages. Never starts by itself. */
export function useStageClock(timing: StageClockTiming): StageClockHandle {
  const { clock, reducedMotion } = useStageClockController(timing);
  const snapshot = useSyncExternalStore(clock.subscribe, clock.getSnapshot, clock.getSnapshot);

  return useMemo(
    () => ({
      ...snapshot,
      reducedMotion,
      play: clock.play,
      pause: clock.pause,
      step: clock.step,
      reset: clock.reset,
      finish: clock.finish,
      clock,
    }),
    [clock, reducedMotion, snapshot],
  );
}
