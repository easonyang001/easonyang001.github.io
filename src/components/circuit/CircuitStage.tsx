import { NUM_COLUMNS, type Circuit } from "../../lib/quantum/circuit.ts";
import type { SimulationResult } from "../../lib/quantum/simulator.ts";
import { Readout } from "../lab/controls/Readout.tsx";
import LabStage from "../lab/stage/LabStage.tsx";
import CircuitDiagram, { LABEL_W, MIN_CELL_W, MIN_ROW_H } from "./CircuitDiagram.tsx";
import Histogram from "./Histogram.tsx";

const PAD = 12;
const GAP = 8;
const MAX_ROW_H = 72;
/** Outcomes below this are treated as absent, here and in the guided task. */
export const VISIBLE_PROBABILITY = 0.02;

interface CircuitResultProps {
  circuit: Circuit;
  /** Simulation of the gates up to `inspectColumn`. */
  result: SimulationResult;
  inspectColumn: number;
}

interface CircuitStageProps extends CircuitResultProps {
  pendingControl: { column: number; qubit: number } | null;
  onCellClick: (column: number, qubit: number) => void;
}

const appliedGates = (circuit: Circuit, inspectColumn: number) =>
  circuit.gates.filter((gate) => gate.column <= inspectColumn).length;

function describe({ circuit, result, inspectColumn }: CircuitResultProps) {
  const visible = result.basisLabels
    .map((label, i) => ({ label, p: result.probabilities[i] }))
    .filter(({ p }) => p > VISIBLE_PROBABILITY);
  const outcomes =
    visible.length > 4
      ? `${visible.length} of ${result.basisLabels.length} outcomes have visible probability`
      : visible.map(({ label, p }) => `P(${label}) = ${p.toFixed(2)}`).join(", ");
  const applied = appliedGates(circuit, inspectColumn);
  return `State after column ${inspectColumn + 1}, ${applied} of ${circuit.gates.length} gates applied: ${outcomes}.`;
}

/** The circuit above the distribution it produces, in one fixed-height figure. */
export function CircuitStage({ circuit, result, inspectColumn, pendingControl, onCellClick }: CircuitStageProps) {
  return (
    <LabStage
      label="Circuit and outcome probabilities"
      description={describe({ circuit, result, inspectColumn })}
      className="h-full"
    >
      {({ width, height }) => {
        const innerWidth = width - PAD * 2;
        const innerHeight = height - PAD * 2;
        const rowHeight = Math.min(
          MAX_ROW_H,
          Math.max(MIN_ROW_H, Math.floor((innerHeight * 0.55) / circuit.numQubits)),
        );
        const cellWidth = Math.max(MIN_CELL_W, Math.floor((innerWidth - LABEL_W) / NUM_COLUMNS));
        const histogramHeight = innerHeight - GAP - circuit.numQubits * rowHeight;
        return (
          <div style={{ padding: PAD }}>
            <div data-lab-visual="circuit">
              <CircuitDiagram
                circuit={circuit}
                pendingControl={pendingControl}
                onCellClick={onCellClick}
                measurements={result.measurements}
                inspectColumn={inspectColumn}
                cellWidth={cellWidth}
                rowHeight={rowHeight}
              />
            </div>
            <div data-lab-visual="probabilities" style={{ marginTop: GAP }}>
              <Histogram
                basisLabels={result.basisLabels}
                probabilities={result.probabilities}
                width={innerWidth}
                height={histogramHeight}
              />
            </div>
          </div>
        );
      }}
    </LabStage>
  );
}

export function CircuitReadouts({ circuit, result, inspectColumn }: CircuitResultProps) {
  const states = result.probabilities.length;
  const visible = result.probabilities.filter((p) => p > VISIBLE_PROBABILITY).length;
  const applied = appliedGates(circuit, inspectColumn);
  // A qubit can be measured more than once; the last outcome is the current one.
  const outcomes = new Map(result.measurements.map((m) => [m.qubit, m.outcome]));
  const measured = [...outcomes].sort(([a], [b]) => a - b);
  return (
    <>
      <Readout live={false} label="Gates" value={String(applied)} unit={`/ ${circuit.gates.length}`} valueText={`${applied} of ${circuit.gates.length} applied`} />
      <Readout live={false} label="Outcomes" value={String(visible)} unit={`/ ${states}`} valueText={`${visible} of ${states} basis states have visible probability`} />
      <Readout live={false} label="Max P" value={Math.max(...result.probabilities).toFixed(4)} />
      <Readout
        live={false}
        label="Measured"
        value={measured.map(([qubit, outcome]) => `q${qubit}=${outcome}`).join(" ") || "–"}
        valueText={measured.map(([qubit, outcome]) => `qubit ${qubit} gave ${outcome}`).join(", ") || "no qubit yet"}
      />
    </>
  );
}
