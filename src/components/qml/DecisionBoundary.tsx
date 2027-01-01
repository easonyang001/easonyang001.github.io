import { useMemo } from "react";
import type { TrainingTrajectory } from "../../lib/qml/trajectory.ts";
import type { Dataset } from "../../lib/qml/types.ts";
import { labPalette } from "../../lib/viz/labPalette.ts";
import { MAGMA_CSS_GRADIENT } from "../../lib/viz/magma.ts";
import { useAnnealingStep, useSettledStep } from "../lab/annealing/useAnnealingStep.ts";
import { Readout } from "../lab/controls/Readout.tsx";
import LabStage from "../lab/stage/LabStage.tsx";
import type { StageClock } from "../lab/stage/stageClock.ts";
import AngleDials from "./AngleDials.tsx";
import { createBoundaryPainter, vqcPlotLayout } from "./boundaryPlot.ts";
import LossCurve from "./LossCurve.tsx";

interface TrainingProps {
  trajectory: TrainingTrajectory;
  clock: StageClock;
}

interface DecisionBoundaryProps extends TrainingProps {
  datasetName: string;
  dataset: Dataset;
  layers: number;
  epochMs: number;
}

const plotLabel = "absolute whitespace-nowrap font-mono text-[11px] leading-4 text-text-secondary";

const Legend = () => (
  <ul className="absolute left-3 right-3 top-3 flex gap-x-4 text-[12px] leading-4 text-text-secondary md:left-6 md:top-5">
    <li className="flex items-center gap-1.5">
      <svg width="10" height="10"><circle cx="5" cy="5" r="4.5" fill={labPalette.categoryA} /></svg>
      Class 0
    </li>
    <li className="flex items-center gap-1.5">
      <svg width="10" height="10"><path d="M5 0 10 9H0Z" fill={labPalette.categoryB} /></svg>
      Class 1
    </li>
    <li className="flex items-center gap-1.5">
      <svg width="16" height="4"><path d="M0 2H16" stroke={labPalette.target} strokeWidth="2" /></svg>
      Boundary
    </li>
  </ul>
);

/** The signature figure: the boundary at the shown epoch, beside the loss that led there. */
export default function DecisionBoundary({ trajectory, clock, datasetName, dataset, layers, epochMs }: DecisionBoundaryProps) {
  const { weights, losses, accuracies } = trajectory;
  const epochs = losses.length - 1;
  const epoch = useSettledStep(clock, epochs);
  const draw = useMemo(
    () => createBoundaryPainter(weights, layers, dataset, clock),
    [weights, layers, dataset, clock],
  );
  const correct = Math.round(accuracies[epoch] * dataset.length);

  return (
    <LabStage
      label="Decision boundary and training loss"
      description={`${datasetName}, ${layers} ${layers === 1 ? "layer" : "layers"}, epoch ${epoch} of ${epochs}. It classifies ${correct} of ${dataset.length} training points correctly. Loss ${losses[epoch].toFixed(3)}.`}
      draw={draw}
      clock={clock}
      className="h-full"
    >
      {({ width, height }) => {
        const { wide, left, top, side, columnLeft, columnWidth } = vqcPlotLayout(width, height);
        const lossTop = top + 20;
        const lossHeight = wide ? Math.round(side * 0.5) : side - 20;
        return (
          <div aria-hidden="true">
            <Legend />
            <div className="pointer-events-none absolute" style={{ left, top, width: side, height: side }}>
              <div data-lab-visual="decision-boundary" className="h-full" />
            </div>
            <div
              className="absolute flex items-center gap-2 font-mono text-[11px] leading-4 text-text-secondary"
              style={{ left, top: top + side + (wide ? 12 : 8), width: side }}
            >
              <span className="whitespace-nowrap">P(class 1)</span>
              <span>0</span>
              <span className="h-2 flex-1" style={{ background: MAGMA_CSS_GRADIENT }} />
              <span>1</span>
            </div>

            <span className={plotLabel} style={{ left: columnLeft, top: top - 2 }}>Loss</span>
            <div className="absolute" style={{ left: columnLeft, top: lossTop, width: columnWidth, height: lossHeight }}>
              <div data-lab-visual="loss-curve" className="h-full">
                <LossCurve trajectory={trajectory} clock={clock} epochMs={epochMs} width={columnWidth} height={lossHeight} />
              </div>
            </div>
            <div
              className="absolute flex justify-between font-mono text-[11px] leading-4 text-text-secondary"
              style={{ left: columnLeft, top: lossTop + lossHeight + 8, width: columnWidth }}
            >
              <span>0</span>
              <span>Epoch</span>
              <span>{epochs}</span>
            </div>

            {wide && (
              <div className="absolute" style={{ left: columnLeft, bottom: height - top - side - 28, width: columnWidth }}>
                <p className="mb-2 font-mono text-[11px] leading-4 text-text-secondary">Circuit angles (dashed: start)</p>
                <AngleDials trajectory={trajectory} clock={clock} />
              </div>
            )}
          </div>
        );
      }}
    </LabStage>
  );
}

/** Numbers under the stage. The stage announces them, so these stay silent. */
export function TrainingReadouts({ trajectory, clock }: TrainingProps) {
  const { losses, accuracies } = trajectory;
  const epochs = losses.length - 1;
  const epoch = useAnnealingStep(clock, epochs);
  const change = losses[epoch] - losses[0];
  return (
    <>
      <Readout live={false} label="Epoch" value={String(epoch)} unit={`/ ${epochs}`} valueText={`${epoch} of ${epochs}`} />
      <Readout live={false} label="Loss" value={losses[epoch].toFixed(3)} />
      <Readout
        live={false}
        label="Change"
        value={`${change < 0 ? "−" : "+"}${Math.abs(change).toFixed(3)}`}
        valueText={`loss changed by ${change.toFixed(3)} since epoch 0`}
      />
      <Readout live={false} label="Acc." value={`${(accuracies[epoch] * 100).toFixed(1)}%`} valueText={`training accuracy ${(accuracies[epoch] * 100).toFixed(1)} percent`} />
    </>
  );
}
