import { useRef, type PointerEvent } from "react";
import type { TrainingTrajectory } from "../../lib/qml/trajectory.ts";
import { labPalette } from "../../lib/viz/labPalette.ts";
import { useAnnealingStep } from "../lab/annealing/useAnnealingStep.ts";
import type { StageClock } from "../lab/stage/stageClock.ts";

interface LossCurveProps {
  trajectory: TrainingTrajectory;
  clock: StageClock;
  /** Clock time of one epoch, in ms. */
  epochMs: number;
  width: number;
  height: number;
}

const INSET = 6;

/**
 * Loss up to the shown epoch; what was already trained beyond it stays dimmed.
 * Dragging across it moves the timeline, like the Epoch slider.
 */
export default function LossCurve({ trajectory, clock, epochMs, width, height }: LossCurveProps) {
  const { losses } = trajectory;
  const epochs = losses.length - 1;
  const epoch = useAnnealingStep(clock, epochs);
  const trained = useRef({ trajectory, epoch });
  if (trained.current.trajectory !== trajectory || clock.getSnapshot().status === "idle") {
    trained.current = { trajectory, epoch };
  }
  trained.current.epoch = Math.max(trained.current.epoch, epoch);

  const highest = Math.max(...losses);
  const xOf = (index: number) => INSET + (index / epochs) * (width - 2 * INSET);
  const yOf = (loss: number) => height - (loss / highest) * (height - INSET);
  const path = (from: number, to: number) =>
    losses
      .slice(from, to + 1)
      .map((loss, i) => `${i === 0 ? "M" : "L"}${xOf(from + i).toFixed(1)} ${yOf(loss).toFixed(1)}`)
      .join("");

  const seek = (event: PointerEvent<SVGSVGElement>) => {
    const x = event.clientX - event.currentTarget.getBoundingClientRect().left;
    const target = Math.round(((x - INSET) / (width - 2 * INSET)) * epochs);
    clock.seek(Math.min(epochs, Math.max(0, target)) * epochMs);
  };

  return (
    <svg
      width={width}
      height={height}
      className="block cursor-ew-resize touch-pan-y overflow-visible"
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        seek(event);
      }}
      onPointerMove={(event) => event.buttons > 0 && seek(event)}
    >
      <rect width={width} height={height} fill="transparent" />
      <path d={`M0 0V${height}H${width}`} fill="none" stroke={labPalette.rejected} strokeOpacity="0.4" />
      <path d={path(epoch, trained.current.epoch)} fill="none" stroke={labPalette.rejected} strokeWidth="1.5" strokeDasharray="4 3" />
      <path d={path(0, epoch)} fill="none" stroke={labPalette.categoryA} strokeWidth="2" strokeLinejoin="round" />
      <path d={`M${xOf(epoch)} 0V${height}`} stroke={labPalette.target} strokeOpacity="0.5" />
      <circle cx={xOf(epoch)} cy={yOf(losses[epoch])} r="4" fill={labPalette.target} />
    </svg>
  );
}
