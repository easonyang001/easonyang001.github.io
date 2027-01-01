import { boolFrom, numberFrom } from "./context.ts";
import type { NarrativeConfig } from "./types.ts";

export const CIRCUIT_NARRATIVE: NarrativeConfig = {
  labSlug: "circuit",
  hook: {
    analogy: "A circuit is a score for quantum amplitudes: each gate edits the pattern before measurement.",
    question: "How do local gate choices become a full statevector over all basis states?",
    invitation: "Load a Bell-state example, then remove one gate and compare the histogram.",
  },
  mission: {
    title: "Build quantum behavior",
    estimatedMinutes: 9,
    difficulty: "Intermediate",
    steps: [
      {
        id: "flip", title: "Flip one qubit", question: "What circuit sends |0> to |1>?",
        instruction: "Use one qubit and place an X gate.", focusControl: "gate-palette", focusVisual: "probabilities",
        completion: (ctx) => numberFrom(ctx, "numQubits") === 1 && numberFrom(ctx, "p1") > 0.96,
        successMessage: "The X gate moved all probability from |0> to |1>.", explanation: "The histogram is evidence of the state after the inspected circuit columns.", hint: "Clear the circuit, choose one qubit, select X, then click the first wire.",
      },
      {
        id: "superposition", title: "Create superposition", question: "Which gate creates two equally likely outcomes?",
        instruction: "Build or load a one-qubit H circuit.", focusControl: "examples", focusVisual: "probabilities",
        completion: (ctx) => numberFrom(ctx, "numQubits") === 1 && Math.abs(numberFrom(ctx, "p0") - 0.5) < 0.06,
        successMessage: "H created equal measurement probabilities for |0> and |1>.", explanation: "Equal bars show probability balance; the amplitudes retain phase information too.", hint: "The Superposition example loads a single H gate.",
      },
      {
        id: "interference", title: "Undo through interference", question: "Can a second H remove the visible superposition?",
        instruction: "Place two H gates on the same wire in successive columns.", focusControl: "gate-palette", focusVisual: "circuit",
        completion: (ctx) => numberFrom(ctx, "numQubits") === 1 && numberFrom(ctx, "gateCount") >= 2 && numberFrom(ctx, "p0") > 0.96,
        successMessage: "The second H recombined amplitudes so |0> became certain again.", explanation: "Quantum gates transform amplitudes, so paths can reinforce or cancel.", hint: "Clear, select H, then place it in columns 1 and 2 on q0.",
      },
      {
        id: "bell", title: "Build a Bell state", question: "How can two qubits become correlated?",
        instruction: "Load or build H followed by CNOT on two qubits.", focusControl: "examples", focusVisual: "probabilities",
        completion: (ctx) => numberFrom(ctx, "numQubits") === 2 && boolFrom(ctx, "hasCnot") && numberFrom(ctx, "bellWeight") > 0.96 && numberFrom(ctx, "supportCount") === 2,
        successMessage: "Only |00> and |11> remain: the outcomes are correlated, not independently random.", explanation: "Correlation is the key evidence; each qubit alone looks uncertain, but their outcomes agree.", hint: "Load the Bell example and inspect through the final gate column.",
      },
      {
        id: "distribution", title: "Distribution challenge", question: "Can a larger circuit keep probability on a small correlated set?",
        instruction: "Create or load a three-qubit circuit with at least three gates and two populated outcomes.", focusControl: "examples", focusVisual: "probabilities",
        completion: (ctx) => numberFrom(ctx, "numQubits") >= 3 && numberFrom(ctx, "gateCount") >= 3 && numberFrom(ctx, "supportCount") >= 2,
        successMessage: "The circuit created a structured multi-qubit distribution.", explanation: "The number and placement of nonzero outcomes reveals how gate structure shapes joint behavior.", hint: "The GHZ example is a direct route.",
      },
    ],
    conclusion: {
      takeaway: "Circuit columns transform amplitudes step by step, and the final distribution records their interference and correlation.",
      evidence: (ctx) => `Your inspected circuit uses ${numberFrom(ctx, "gateCount")} gates over ${numberFrom(ctx, "numQubits")} qubits.`,
      equation: "|psi_out> = U_n ... U_2 U_1 |psi_in>", nextLab: "Next: train circuit parameters in the VQC Lab.", nextLabHref: "/lab/vqc",
    },
  },
  modelScope: "This is an exact, noiseless statevector simulation for up to four qubits. It does not model shots, hardware errors, or device connectivity.",
  definitions: [
    { term: "Amplitude", meaning: "A complex coefficient whose squared magnitude gives a measurement probability." },
    { term: "Interference", meaning: "Amplitude contributions combine constructively or destructively before measurement." },
    { term: "Entanglement", meaning: "A joint state that cannot be described as independent states for each qubit." },
  ],
  researchNotes: ["Use the column inspector to compare intermediate statevectors.", "The simulator applies gates in column order with deterministic floating-point arithmetic."],
  screenReaderSummary: (ctx) => `${numberFrom(ctx, "numQubits")} qubits and ${numberFrom(ctx, "gateCount")} gates; ${numberFrom(ctx, "supportCount")} outcomes have visible probability.`,
  insights: [
    {
      id: "empty",
      tag: "tip",
      headline: "Start with one gate",
      body: "An empty circuit stays in |0...0>. Add H to create visible probability spread.",
      condition: (ctx) => numberFrom(ctx, "gateCount") === 0,
    },
    {
      id: "entangling",
      tag: "discovery",
      headline: "Controlled gate in play",
      body: "CNOT can correlate wires so outcomes are no longer explainable one qubit at a time.",
      condition: (ctx) => boolFrom(ctx, "hasCnot"),
      priority: 2,
    },
  ],
  observe: (ctx) => `${numberFrom(ctx, "numQubits")} qubits, ${numberFrom(ctx, "gateCount")} placed gates.`,
};
