import { useMemo, useState } from "react";
import LabNarrative, { CIRCUIT_NARRATIVE, type NarrativeConfig } from "../../components/LabNarrative.tsx";
import AmplitudeTable from "../../components/circuit/AmplitudeTable.tsx";
import { CircuitReadouts, CircuitStage, VISIBLE_PROBABILITY } from "../../components/circuit/CircuitStage.tsx";
import PhaseDiscs from "../../components/circuit/PhaseDiscs.tsx";
import LabShell from "../../components/lab/LabShell.tsx";
import { LabSegmented } from "../../components/lab/controls/LabSegmented.tsx";
import { LabSlider } from "../../components/lab/controls/LabSlider.tsx";
import { GATE_INFO, type CircuitGateName } from "../../lib/quantum/gates.ts";
import {
  MAX_QUBITS,
  MIN_QUBITS,
  NUM_COLUMNS,
  emptyCircuit,
  addGate,
  removeGate,
  clearGates,
  resizeCircuit,
  gateAtCell,
  type Circuit,
} from "../../lib/quantum/circuit.ts";
import { simulate } from "../../lib/quantum/simulator.ts";
import { circuitExamples } from "../../lib/quantum/examples.ts";

const ROTATION_GATES: CircuitGateName[] = ["Rx", "Ry", "Rz"];
const GATE_OPTIONS = GATE_INFO.map(({ name }) => ({ value: name, label: name }));
const QUBIT_OPTIONS = Array.from({ length: MAX_QUBITS - MIN_QUBITS + 1 }, (_, i) => {
  const count = String(MIN_QUBITS + i);
  return { value: count, label: count };
});

// The shell's next step follows labPath, so the narrative's own link is dropped.
const NARRATIVE: NarrativeConfig = {
  ...CIRCUIT_NARRATIVE,
  mission: CIRCUIT_NARRATIVE.mission && {
    ...CIRCUIT_NARRATIVE.mission,
    conclusion: { ...CIRCUIT_NARRATIVE.mission.conclusion, nextLab: undefined, nextLabHref: undefined },
  },
};

const button =
  "min-h-11 rounded-md border border-border-strong px-4 text-small font-medium text-text-primary transition-colors duration-150 hover:bg-surface-raised";

export default function CircuitPage() {
  const [circuit, setCircuit] = useState<Circuit>(() => emptyCircuit(2));
  const [selectedGate, setSelectedGate] = useState<CircuitGateName>("H");
  const [rotationAngleDeg, setRotationAngleDeg] = useState(90);
  const [inspectColumn, setInspectColumn] = useState(NUM_COLUMNS - 1);
  const [placementMessage, setPlacementMessage] = useState<string | null>(null);
  const [pendingControl, setPendingControl] = useState<{ column: number; qubit: number } | null>(
    null
  );

  const inspectedCircuit = useMemo(
    () => ({ ...circuit, gates: circuit.gates.filter((gate) => gate.column <= inspectColumn) }),
    [circuit, inspectColumn]
  );
  const result = useMemo(() => simulate(inspectedCircuit), [inspectedCircuit]);
  const gateCount = circuit.gates.length;
  const hasCnot = circuit.gates.some((gate) => gate.name === "CNOT");
  const probabilityByLabel = Object.fromEntries(
    result.basisLabels.map((label, index) => [label, result.probabilities[index]])
  );
  const narrativeCtx = {
    numQubits: circuit.numQubits,
    gateCount,
    hasCnot,
    selectedGate,
    supportCount: result.probabilities.filter((value) => value > VISIBLE_PROBABILITY).length,
    p0: probabilityByLabel["0"] ?? probabilityByLabel["00"] ?? 0,
    p1: probabilityByLabel["1"] ?? probabilityByLabel["11"] ?? 0,
    bellWeight: (probabilityByLabel["00"] ?? 0) + (probabilityByLabel["11"] ?? 0),
  };

  const handleQubitCount = (n: number) => {
    setCircuit((c) => resizeCircuit(c, n));
    setPendingControl(null);
  };

  const handleCellClick = (column: number, qubit: number) => {
    const existing = gateAtCell(circuit, column, qubit);

    if (selectedGate === "CNOT") {
      if (!pendingControl) {
        setCircuit((c) => (existing ? removeGate(c, existing.id) : c));
        setPendingControl({ column, qubit });
        setPlacementMessage("Control selected. Choose a different qubit in the same column for the target.");
        return;
      }
      if (pendingControl.column === column && pendingControl.qubit !== qubit) {
        const target = gateAtCell(circuit, column, qubit);
        setCircuit((c) => {
          const cleared = target ? removeGate(c, target.id) : c;
          return addGate(cleared, { name: "CNOT", control: pendingControl.qubit, qubit, column });
        });
        setPlacementMessage("CNOT placed.");
      } else {
        setPlacementMessage("Invalid CNOT target: control and target must be different qubits in the same column.");
      }
      setPendingControl(null);
      return;
    }

    const isRotation = ROTATION_GATES.includes(selectedGate);
    const currentParam = isRotation ? (rotationAngleDeg * Math.PI) / 180 : undefined;
    const isSameGate =
      existing &&
      existing.name === selectedGate &&
      existing.control === undefined &&
      (currentParam === undefined || Math.abs((existing.param ?? 0) - currentParam) < 1e-9);

    if (isSameGate) {
      setCircuit((c) => removeGate(c, existing.id));
      setPlacementMessage(`${selectedGate} removed.`);
      return;
    }

    setCircuit((c) => {
      const cleared = existing ? removeGate(c, existing.id) : c;
      return addGate(cleared, { name: selectedGate, qubit, column, param: currentParam });
    });
    setPlacementMessage(
      existing ? `${selectedGate} updated in column ${column + 1}.` : `${selectedGate} placed in column ${column + 1}.`
    );
  };

  const handleClear = () => {
    setCircuit((c) => clearGates(c));
    setPendingControl(null);
    setPlacementMessage("Circuit cleared.");
  };

  const handleExample = (slug: string) => {
    const example = circuitExamples.find((e) => e.slug === slug);
    if (example) {
      setCircuit(example.build());
      setPendingControl(null);
      setPlacementMessage(`${example.name} example loaded.`);
    }
  };

  return (
    <LabShell
      slug="circuit"
      modelLabel="Exact, noiseless statevector simulation for up to four qubits."
      seoDescription="Build a small quantum circuit gate by gate and inspect the resulting state."
      description="Pick a gate, then a place on a wire. For CNOT, pick the control qubit first, then the target in the same column. The bars show the outcome probabilities your circuit produces."
      stage={
        <CircuitStage
          circuit={circuit}
          result={result}
          inspectColumn={inspectColumn}
          pendingControl={pendingControl}
          onCellClick={handleCellClick}
        />
      }
      readouts={<CircuitReadouts circuit={circuit} result={result} inspectColumn={inspectColumn} />}
      controls={
        <>
          <div data-lab-control="gate-palette">
            <LabSegmented
              label="Gate"
              options={GATE_OPTIONS}
              value={selectedGate}
              onChange={(name) => {
                setSelectedGate(name);
                setPendingControl(null);
              }}
            />
            <p className="mt-2 min-h-5 text-small text-text-secondary" aria-live="polite">
              {placementMessage}
            </p>
          </div>
          {ROTATION_GATES.includes(selectedGate) && (
            <LabSlider
              label="Angle"
              value={rotationAngleDeg}
              min={0}
              max={360}
              step={0.1}
              onChange={setRotationAngleDeg}
              format={(value) => `${value.toFixed(1)}°`}
              valueText={(value) => `${value.toFixed(1)} degrees`}
            />
          )}
          <div data-lab-control="inspect-column">
            <LabSlider
              label="Through column"
              value={inspectColumn + 1}
              min={1}
              max={NUM_COLUMNS}
              onChange={(column) => setInspectColumn(column - 1)}
              format={(value) => `${value} / ${NUM_COLUMNS}`}
              valueText={(value) => `Column ${value} of ${NUM_COLUMNS}`}
            />
          </div>
          <LabSegmented
            label="Qubits"
            options={QUBIT_OPTIONS}
            value={String(circuit.numQubits)}
            onChange={(count) => handleQubitCount(Number(count))}
          />
          <div data-lab-control="examples" role="group" aria-labelledby="circuit-examples">
            <p id="circuit-examples" className="mb-2 font-mono text-mono-label uppercase text-text-secondary">
              Examples
            </p>
            <div className="flex flex-wrap gap-2">
              {circuitExamples.map((example) => (
                <button key={example.slug} type="button" onClick={() => handleExample(example.slug)} className={button}>
                  {example.name}
                </button>
              ))}
            </div>
          </div>
          <button type="button" onClick={handleClear} className={`${button} w-full`}>
            Clear circuit
          </button>
        </>
      }
    >
      <section aria-labelledby="statevector-title" className="mb-12">
        <h2 id="statevector-title" className="mb-2 text-h3 text-text-primary">
          State after column {inspectColumn + 1}
        </h2>
        <p className="mb-6 max-w-prose text-small text-text-secondary">
          The filled area is the probability. The needle is the phase: 0° points right and angles turn
          counterclockwise.
        </p>
        <PhaseDiscs basisLabels={result.basisLabels} statevector={result.statevector} />
        <AmplitudeTable
          basisLabels={result.basisLabels}
          statevector={result.statevector}
          probabilities={result.probabilities}
        />
      </section>
      <LabNarrative config={NARRATIVE} ctx={narrativeCtx} />
    </LabShell>
  );
}
