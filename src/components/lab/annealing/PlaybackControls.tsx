import { useSyncExternalStore } from "react";
import { LabSlider } from "../controls/LabSlider.tsx";
import type { StageClock } from "../stage/stageClock.ts";
import { useAnnealingStep } from "./useAnnealingStep.ts";

export const primaryButton =
  "min-h-11 min-w-0 flex-1 rounded-md bg-accent-strong px-4 text-small font-medium text-text-primary transition-colors duration-150 hover:bg-accent-strong/85";
export const secondaryButton =
  "min-h-11 shrink-0 rounded-md border border-border-strong px-4 text-small font-medium text-text-primary transition-colors duration-150 hover:bg-surface-raised disabled:cursor-not-allowed disabled:opacity-50";

interface PlaybackControlsProps {
  clock: StageClock;
  /** Length of a run on the clock, in ms. */
  duration: number;
  steps: number;
  reducedMotion: boolean;
}

/** Run / pause / step / reset, and the step scrubber. */
export default function PlaybackControls({ clock, duration, steps, reducedMotion }: PlaybackControlsProps) {
  const getStatus = () => clock.getSnapshot().status;
  const status = useSyncExternalStore(clock.subscribe, getStatus, getStatus);
  const step = useAnnealingStep(clock, steps);
  const playing = status === "playing";

  return (
    <>
      <div className="flex gap-2">
        {reducedMotion ? (
          <button type="button" onClick={clock.play} className={primaryButton}>
            Step
          </button>
        ) : (
          <>
            <button type="button" onClick={playing ? clock.pause : clock.play} className={primaryButton}>
              {playing ? "Pause" : status === "paused" ? "Resume" : status === "ended" ? "Run again" : "Run"}
            </button>
            <button type="button" onClick={clock.step} disabled={status === "ended"} className={secondaryButton}>
              Step
            </button>
          </>
        )}
        <button type="button" onClick={clock.reset} className={secondaryButton}>
          Reset
        </button>
      </div>
      <div data-lab-control="trace">
        <LabSlider
          label="Trace"
          value={step}
          min={0}
          max={steps}
          onChange={(next) => clock.seek((next / steps) * duration)}
          format={(value) => `${value} / ${steps}`}
          valueText={(value) => `Step ${value} of ${steps}`}
        />
      </div>
    </>
  );
}
