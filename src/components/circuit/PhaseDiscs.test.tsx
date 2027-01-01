import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { emptyCircuit, type PlacedGate } from "../../lib/quantum/circuit.ts";
import { circuitExamples } from "../../lib/quantum/examples.ts";
import { simulate } from "../../lib/quantum/simulator.ts";
import { phaseDegrees } from "./phaseDegrees.ts";
import PhaseDiscs from "./PhaseDiscs.tsx";

const names = (circuit: Parameters<typeof simulate>[0]) => {
  const { basisLabels, statevector } = simulate(circuit);
  const html = renderToStaticMarkup(<PhaseDiscs basisLabels={basisLabels} statevector={statevector} />);
  return [...html.matchAll(/role="img" aria-label="([^"]*)"/g)].map((match) => match[1]);
};
const oneQubit = (...gates: Partial<PlacedGate>[]) => ({
  ...emptyCircuit(1),
  gates: gates.map((gate, column) => ({ id: String(column), qubit: 0, column, ...gate }) as PlacedGate),
});

describe("PhaseDiscs", () => {
  it("names two equal discs for the Bell state", () => {
    expect(names(circuitExamples.find((e) => e.slug === "bell")!.build())).toEqual([
      "|00⟩: 50%, relative phase 0°",
      "|01⟩: 0%",
      "|10⟩: 0%",
      "|11⟩: 50%, relative phase 0°",
    ]);
  });

  it("shows phases the probabilities hide", () => {
    expect(names(oneQubit({ name: "H" }, { name: "S" }))[1]).toBe("|1⟩: 50%, relative phase 90°");
    expect(names(oneQubit({ name: "H" }, { name: "Z" }))[1]).toBe("|1⟩: 50%, relative phase 180°");
    expect(names(oneQubit({ name: "H" }, { name: "Z" }, { name: "S" }))[1]).toBe("|1⟩: 50%, relative phase 270°");
  });

  it("gives no phase to an amplitude that interference cancelled", () => {
    expect(names(oneQubit({ name: "H" }, { name: "H" }))).toEqual(["|0⟩: 100%, relative phase 0°", "|1⟩: 0%"]);
  });
});

describe("phaseDegrees", () => {
  const { statevector } = simulate(oneQubit({ name: "Rz", param: Math.PI / 2 }));

  it("drops the global phase Rz puts on |0⟩", () => {
    expect(phaseDegrees(statevector)[0]).toBe(0);
    expect(phaseDegrees(statevector, true)[0]).toBe(315);
  });

  it("measures from the first amplitude that is present", () => {
    const flipped = simulate(oneQubit({ name: "X" }, { name: "S" })).statevector;
    expect(phaseDegrees(flipped)[1]).toBe(0);
    expect(phaseDegrees(flipped, true)[1]).toBe(90);
  });
});
