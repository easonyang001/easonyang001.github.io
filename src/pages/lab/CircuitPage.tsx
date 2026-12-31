import { useMemo, useState } from "react";
import LabNarrative, { CIRCUIT_NARRATIVE } from "../../components/LabNarrative.tsx";
import ToolPageLayout from "../../components/ToolPageLayout.tsx";
import { Segmented, SegmentedButton } from "../../components/Segmented.tsx";
import CircuitDiagram from "../../components/circuit/CircuitDiagram.tsx";
import Histogram from "../../components/circuit/Histogram.tsx";
import AmplitudeTable from "../../components/circuit/AmplitudeTable.tsx";
import { GATE_INFO, CATEGORY_COLORS, type CircuitGateName } from "../../lib/quantum/gates.ts";
import {
  MAX_QUBITS,
  MIN_QUBITS,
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

export default function CircuitPage() {
  const [circuit, setCircuit] = useState<Circuit>(() => emptyCircuit(2));
  const [selectedGate, setSelectedGate] = useState<CircuitGateName>("H");
  const [rotationAngleDeg, setRotationAngleDeg] = useState(90);
  const [inspectColumn, setInspectColumn] = useState(7);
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
    supportCount: result.probabilities.filter((value) => value > 0.02).length,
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
  };

  const handleExample = (slug: string) => {
    const example = circuitExamples.find((e) => e.slug === slug);
    if (example) {
      setCircuit(example.build());
      setPendingControl(null);
    }
  };

  return (
    <ToolPageLayout
      title="Circuit Playground"
      path="/lab/circuit"
      seoDescription="Build a small quantum circuit gate by gate and inspect the resulting state."
      description={
        <p className="mt-2 text-small text-text-secondary">
          Pick a gate, click a wire to place it. For CNOT, click the control qubit first, then the
          target on the same column.
        </p>
      }
      panel={
        <>
          <div>
            <p className="mb-3 font-mono text-mono-label uppercase text-text-muted">Qubits</p>
            <Segmented>
              {Array.from({ length: MAX_QUBITS - MIN_QUBITS + 1 }, (_, i) => MIN_QUBITS + i).map(
                (n) => (
                  <SegmentedButton
                    key={n}
                    active={circuit.numQubits === n}
                    onClick={() => handleQubitCount(n)}
                  >
                    {n}
                  </SegmentedButton>
                )
              )}
            </Segmented>
          </div>

          <div className="mt-6">
            <p className="mb-3 font-mono text-mono-label uppercase text-text-muted">Gate</p>
            <div className="flex flex-wrap gap-2">
              {GATE_INFO.map((info) => {
                const colors = CATEGORY_COLORS[info.category];
                const active = selectedGate === info.name;
                return (
                  <button
                    key={info.name}
                    onClick={() => {
                      setSelectedGate(info.name);
                      setPendingControl(null);
                    }}
                    className="rounded-panel px-3 py-2 text-small font-medium transition-colors duration-150"
                    style={{
                      backgroundColor: active ? colors.fill : "transparent",
                      color: active ? colors.text : "#94A3B8",
                      border: `1px solid ${active ? colors.fill : "#1E293B"}`,
                    }}
                  >
                    {info.name}
                  </button>
                );
              })}
            </div>
            <p className="mt-3 min-h-5 text-small text-text-secondary" aria-live="polite">
              {placementMessage}
            </p>
          </div>

          {ROTATION_GATES.includes(selectedGate) && (
            <div className="mt-6">
              <div className="mb-2 flex items-center justify-between">
                <label className="font-mono text-mono-label uppercase text-text-muted">Angle</label>
                <span className="readout font-mono text-small text-text-primary">
                  {rotationAngleDeg.toFixed(1)}°
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={360}
                step={0.1}
                value={rotationAngleDeg}
                onChange={(e) => setRotationAngleDeg(Number(e.target.value))}
                className="slider"
              />
            </div>
          )}

          <div className="mt-6">
            <p className="mb-3 font-mono text-mono-label uppercase text-text-muted">Examples</p>
            <div className="flex flex-col gap-2">
              {circuitExamples.map((example) => (
                <button
                  key={example.slug}
                  onClick={() => handleExample(example.slug)}
                  className="rounded-md border border-border px-3 py-2 text-left text-small font-medium text-text-secondary transition-colors duration-150 hover:border-border-strong hover:text-text-primary"
                >
                  {example.name}
                </button>
              ))}
            </div>
          </div>

          <button
            onClick={handleClear}
            className="mt-6 w-full rounded-md border border-border px-3 py-2 text-small font-medium text-text-secondary transition-colors duration-150 hover:border-border-strong hover:text-text-primary"
          >
            Clear Circuit
          </button>
        </>
      }
    >
      <LabNarrative config={CIRCUIT_NARRATIVE} ctx={narrativeCtx}>
        <p className="mb-4 font-mono text-mono-label uppercase text-text-muted">Circuit</p>
        <div data-lab-visual="circuit">
          <CircuitDiagram
            circuit={circuit}
            pendingControl={pendingControl}
            onCellClick={handleCellClick}
            measurements={result.measurements}
          />
          <div className="mt-4" data-lab-control="inspect-column">
            <div className="mb-2 flex items-center justify-between gap-4">
              <label className="font-mono text-mono-label uppercase text-text-muted" htmlFor="circuit-column">
                Inspect state through column
              </label>
              <span className="readout font-mono text-small text-text-primary">{inspectColumn + 1} / 8</span>
            </div>
            <input id="circuit-column" className="slider" type="range" min={0} max={7} value={inspectColumn} onChange={(event) => setInspectColumn(Number(event.target.value))} />
          </div>

          {result.measurements.length > 0 && (
            <div className="mt-4 rounded-panel border border-panel-border bg-accent-subtle px-4 py-3" aria-live="polite">
              <p className="mb-1 font-mono text-mono-label uppercase text-text-muted">Measured</p>
              <p className="readout font-mono text-small text-text-primary">
                {result.measurements.map((m) => `q${m.qubit} → |${m.outcome}⟩`).join("   ")}
              </p>
            </div>
          )}
        </div>

        <div className="mt-12 grid gap-10 lg:grid-cols-2">
          <div className="min-w-0" data-lab-visual="probabilities">
            <p className="mb-4 font-mono text-mono-label uppercase text-text-muted">
              Probability Distribution
            </p>
            <Histogram basisLabels={result.basisLabels} probabilities={result.probabilities} />
          </div>
          <div className="min-w-0">
            <p className="mb-4 font-mono text-mono-label uppercase text-text-muted">Statevector</p>
            <AmplitudeTable
              basisLabels={result.basisLabels}
              statevector={result.statevector}
              probabilities={result.probabilities}
            />
          </div>
        </div>
      </LabNarrative>
    </ToolPageLayout>
  );
}
