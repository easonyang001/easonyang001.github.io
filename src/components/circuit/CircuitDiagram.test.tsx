// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { emptyCircuit } from "../../lib/quantum/circuit.ts";
import { circuitExamples } from "../../lib/quantum/examples.ts";
import CircuitDiagram from "./CircuitDiagram.tsx";

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

const tabStops = () => [...host.querySelectorAll('[tabindex="0"]')].map((cell) => cell.getAttribute("data-cell"));
const press = (key: string) =>
  act(() => void document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true })));

describe("CircuitDiagram", () => {
  it("is one tab stop that arrow keys move, and keeps it when qubits are removed", () => {
    const onCellClick = vi.fn();
    const render = (qubits: number) =>
      act(() => root.render(<CircuitDiagram circuit={emptyCircuit(qubits)} pendingControl={null} onCellClick={onCellClick} />));
    render(4);
    expect(tabStops()).toEqual(["0-0"]);

    act(() => host.querySelector<SVGRectElement>('[tabindex="0"]')!.focus());
    press("ArrowUp");
    expect(tabStops()).toEqual(["0-0"]);
    press("End");
    press("ArrowDown");
    press("ArrowDown");
    expect(tabStops()).toEqual(["7-2"]);
    press("Enter");
    expect(onCellClick).toHaveBeenCalledWith(7, 2);

    render(1);
    expect(tabStops()).toEqual(["7-0"]);
  });

  it("names what each cell holds", () => {
    const bell = circuitExamples.find((example) => example.slug === "bell")!.build();
    act(() => root.render(<CircuitDiagram circuit={bell} pendingControl={null} onCellClick={() => {}} />));
    const name = (cell: string) => host.querySelector(`[data-cell="${cell}"]`)!.getAttribute("aria-label");
    expect(name("0-0")).toBe("Qubit 0, column 1: H gate");
    expect(name("1-0")).toBe("Qubit 0, column 2: CNOT control");
    expect(name("1-1")).toBe("Qubit 1, column 2: CNOT target");
    expect(name("0-1")).toBe("Qubit 1, column 1: empty");
  });
});
