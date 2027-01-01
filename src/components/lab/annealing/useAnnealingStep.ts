import { useRef, useSyncExternalStore } from "react";
import type { StageClock } from "../stage/stageClock.ts";

const stepAt = (clock: StageClock, steps: number) =>
  Math.min(steps, Math.floor(clock.getSnapshot().progress * steps + 1e-9));

/** Current annealing step; re-renders once per step while playing. */
export function useAnnealingStep(clock: StageClock, steps: number): number {
  const getStep = () => stepAt(clock, steps);
  return useSyncExternalStore(clock.subscribe, getStep, getStep);
}

/** Like `useAnnealingStep`, but holds still during playback and catches up when it stops. */
export function useSettledStep(clock: StageClock, steps: number): number {
  const held = useRef(0);
  const getStep = () => {
    if (clock.getSnapshot().status !== "playing") held.current = stepAt(clock, steps);
    return Math.min(held.current, steps);
  };
  return useSyncExternalStore(clock.subscribe, getStep, getStep);
}
