import { useSyncExternalStore } from "react";
import { primaryButton, secondaryButton } from "../lab/annealing/PlaybackControls.tsx";
import { useAnnealingStep } from "../lab/annealing/useAnnealingStep.ts";
import { LabSlider } from "../lab/controls/LabSlider.tsx";
import type { StageClock } from "../lab/stage/stageClock.ts";

const TRAIN_LABEL = { idle: "Train", playing: "Pause", paused: "Resume", ended: "Train again" } as const;

interface TrainingControlsProps {
  clock: StageClock;
  epochs: number;
  epochMs: number;
  reducedMotion: boolean;
}

/** Train / pause / step / reset, and the timeline over every epoch. */
export default function TrainingControls({ clock, epochs, epochMs, reducedMotion }: TrainingControlsProps) {
  const getStatus = () => clock.getSnapshot().status;
  const status = useSyncExternalStore(clock.subscribe, getStatus, getStatus);
  const epoch = useAnnealingStep(clock, epochs);

  return (
    <div data-lab-control="training" className="space-y-4">
      <div className="flex gap-2">
        {reducedMotion ? (
          <button type="button" onClick={clock.play} className={primaryButton}>
            Step
          </button>
        ) : (
          <>
            <button type="button" onClick={status === "playing" ? clock.pause : clock.play} className={primaryButton}>
              {TRAIN_LABEL[status]}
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
      <LabSlider
        label="Timeline"
        value={epoch}
        min={0}
        max={epochs}
        onChange={(next) => clock.seek(next * epochMs)}
        format={(value) => `${value} / ${epochs}`}
        valueText={(value) => `Epoch ${value} of ${epochs}`}
      />
    </div>
  );
}
