import { useRef, useState, type KeyboardEvent } from "react";
import { CATEGORY_COLORS, gateCategory } from "../../lib/quantum/gates.ts";
import { NUM_COLUMNS, gateAtCell, type Circuit, type PlacedGate } from "../../lib/quantum/circuit.ts";
import type { Measurement } from "../../lib/quantum/simulator.ts";
import { labPalette } from "../../lib/viz/labPalette.ts";

const WIRE_COLOR = "#334155";
const PENDING_COLOR = "#8B5CF6";

/** Smallest cell that is still a full touch target. */
export const MIN_CELL_W = 56;
export const MIN_ROW_H = 44;
export const LABEL_W = 32;
const GATE_SIZE = 36;

interface CircuitDiagramProps {
  circuit: Circuit;
  pendingControl: { column: number; qubit: number } | null;
  onCellClick: (column: number, qubit: number) => void;
  measurements?: Measurement[];
  /** Gates after this column are drawn as outlines: they are not in the result. */
  inspectColumn?: number;
  cellWidth?: number;
  rowHeight?: number;
}

function describeCell(gate: PlacedGate | undefined, qubit: number) {
  if (!gate) return "empty";
  if (gate.control === undefined) return `${gate.name} gate`;
  return gate.control === qubit ? "CNOT control" : "CNOT target";
}

export default function CircuitDiagram({
  circuit,
  pendingControl,
  onCellClick,
  measurements = [],
  inspectColumn = NUM_COLUMNS - 1,
  cellWidth = MIN_CELL_W,
  rowHeight = MIN_ROW_H,
}: CircuitDiagramProps) {
  const gridRef = useRef<SVGSVGElement>(null);
  const [activeCell, setActiveCell] = useState({ column: 0, qubit: 0 });
  const width = NUM_COLUMNS * cellWidth;
  const height = circuit.numQubits * rowHeight;
  const qubits = Array.from({ length: circuit.numQubits }, (_, q) => q);
  const columns = Array.from({ length: NUM_COLUMNS }, (_, c) => c);
  // The active row can disappear when the qubit count shrinks.
  const activeQubit = Math.min(activeCell.qubit, circuit.numQubits - 1);

  const cx = (column: number) => column * cellWidth + cellWidth / 2;
  const cy = (qubit: number) => qubit * rowHeight + rowHeight / 2;

  const handleKeyDown = (event: KeyboardEvent, column: number, qubit: number) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onCellClick(column, qubit);
      return;
    }
    const target = {
      ArrowLeft: [column - 1, qubit],
      ArrowRight: [column + 1, qubit],
      ArrowUp: [column, qubit - 1],
      ArrowDown: [column, qubit + 1],
      Home: [0, qubit],
      End: [NUM_COLUMNS - 1, qubit],
    }[event.key];
    if (!target) return;
    event.preventDefault();
    gridRef.current?.querySelector<SVGRectElement>(`[data-cell="${target[0]}-${target[1]}"]`)?.focus();
  };

  return (
    <div className="flex">
      {/* Outside the scroller, so the wire names stay put on phones. */}
      <svg width={LABEL_W} height={height} aria-hidden="true" className="shrink-0">
        {qubits.map((q) => (
          <text key={q} x={0} y={cy(q) + 4} className="font-mono" fontSize="12" fill={labPalette.rejected}>
            q{q}
          </text>
        ))}
      </svg>
      <div className="min-w-0 flex-1 overflow-x-auto [scrollbar-width:none]">
        <svg
          ref={gridRef}
          width={width}
          height={height}
          role="group"
          aria-label="Circuit grid. Arrow keys move between cells, Enter places the selected gate."
          className="block"
        >
          {columns.map((col) =>
            qubits.map((q) => (
              <g key={`${col}-${q}`}>
                <rect
                  data-cell={`${col}-${q}`}
                  x={col * cellWidth}
                  y={q * rowHeight}
                  width={cellWidth}
                  height={rowHeight}
                  className="peer cursor-pointer fill-transparent outline-none"
                  role="button"
                  tabIndex={col === activeCell.column && q === activeQubit ? 0 : -1}
                  aria-label={`Qubit ${q}, column ${col + 1}: ${describeCell(gateAtCell(circuit, col, q), q)}`}
                  onFocus={() => setActiveCell({ column: col, qubit: q })}
                  onClick={() => onCellClick(col, q)}
                  onKeyDown={(event) => handleKeyDown(event, col, q)}
                />
                <rect
                  x={col * cellWidth + 1}
                  y={q * rowHeight + 1}
                  width={cellWidth - 2}
                  height={rowHeight - 2}
                  rx="4"
                  pointerEvents="none"
                  className="fill-transparent transition-colors duration-150 peer-hover:fill-surface-raised peer-focus-visible:stroke-accent peer-focus-visible:stroke-2"
                />
              </g>
            )),
          )}

          <g pointerEvents="none" aria-hidden="true">
            {qubits.map((q) => (
              <g key={q}>
                <line x1={0} y1={cy(q)} x2={width} y2={cy(q)} stroke={WIRE_COLOR} />
                {columns.map((col) => (
                  <circle key={col} cx={cx(col)} cy={cy(q)} r="2" fill={labPalette.rejected} />
                ))}
              </g>
            ))}

            {inspectColumn < NUM_COLUMNS - 1 && (
              <line
                x1={(inspectColumn + 1) * cellWidth}
                y1={0}
                x2={(inspectColumn + 1) * cellWidth}
                y2={height}
                stroke={labPalette.target}
                strokeDasharray="4 3"
              />
            )}

            {pendingControl && (
              <circle
                cx={cx(pendingControl.column)}
                cy={cy(pendingControl.qubit)}
                r="8"
                fill="none"
                stroke={PENDING_COLOR}
                strokeWidth="2"
                strokeDasharray="3 2"
              />
            )}

            {circuit.gates.map((gate) => {
              const applied = gate.column <= inspectColumn;
              const colors = CATEGORY_COLORS[gateCategory(gate.name)];
              const x = cx(gate.column);
              const y = cy(gate.qubit);

              if (gate.name === "CNOT" && gate.control !== undefined) {
                const controlY = cy(gate.control);
                const stroke = applied ? colors.fill : labPalette.rejected;
                return (
                  <g key={gate.id} stroke={stroke} strokeWidth="1.5" fill="none">
                    <line x1={x} y1={controlY} x2={x} y2={y} strokeDasharray={applied ? undefined : "3 2"} />
                    <circle cx={x} cy={controlY} r="5" fill={applied ? stroke : "#0B1220"} />
                    <circle cx={x} cy={y} r="10" />
                    <path d={`M${x - 10} ${y}h20M${x} ${y - 10}v20`} />
                  </g>
                );
              }

              const measurement =
                gate.name === "M"
                  ? measurements.find((m) => m.qubit === gate.qubit && m.column === gate.column)
                  : undefined;

              return (
                <g key={gate.id}>
                  <rect
                    x={x - GATE_SIZE / 2}
                    y={y - GATE_SIZE / 2}
                    width={GATE_SIZE}
                    height={GATE_SIZE}
                    rx="4"
                    fill={applied ? colors.fill : "#0B1220"}
                    stroke={labPalette.rejected}
                    strokeDasharray={applied ? undefined : "3 2"}
                  />
                  <text
                    x={x}
                    y={y + 4}
                    textAnchor="middle"
                    fontSize={measurement ? "11" : "12"}
                    fontWeight="500"
                    fill={applied ? colors.text : labPalette.rejected}
                    className="font-mono"
                  >
                    {measurement ? `${gate.name}→${measurement.outcome}` : gate.name}
                  </text>
                </g>
              );
            })}
          </g>
        </svg>
      </div>
    </div>
  );
}
