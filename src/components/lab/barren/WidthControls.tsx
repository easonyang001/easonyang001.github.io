import { useSyncExternalStore } from "react";
import { primaryButton } from "../annealing/PlaybackControls.tsx";
import { LabSlider } from "../controls/LabSlider.tsx";
import type { StageClock } from "../stage/stageClock.ts";
import { MAX_QUBITS } from "./plateauPlot.ts";
import { useQubits } from "./PlateauStage.tsx";

interface WidthControlsProps {
  clock: StageClock;
  /** Time on the clock between two widths, in ms. */
  stepMs: number;
  reducedMotion: boolean;
}

/** The clock is the circuit width: play it, or set it with the slider. */
export default function WidthControls({ clock, stepMs, reducedMotion }: WidthControlsProps) {
  const getStatus = () => clock.getSnapshot().status;
  const status = useSyncExternalStore(clock.subscribe, getStatus, getStatus);
  const qubits = useQubits(clock);

  let action = { label: `Grow to ${MAX_QUBITS} qubits`, run: clock.play };
  if (status === "playing") action = { label: "Pause", run: clock.pause };
  else if (reducedMotion) {
    action = status === "ended"
      ? { label: "Back to 1 qubit", run: clock.reset }
      : { label: "Add a qubit", run: clock.step };
  } else if (status === "ended") action = { label: "Grow again from 1", run: clock.play };

  return (
    <>
      <div className="flex">
        <button type="button" onClick={action.run} className={primaryButton}>{action.label}</button>
      </div>
      <div data-lab-control="qubits">
        <LabSlider
          label="Qubits"
          value={qubits}
          min={1}
          max={MAX_QUBITS}
          onChange={(next) => clock.seek((next - 1) * stepMs)}
        />
      </div>
    </>
  );
}
