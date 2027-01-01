import { numberFrom } from "./context.ts";
import type { NarrativeConfig } from "./types.ts";

export const BLOCH_NARRATIVE: NarrativeConfig = {
  labSlug: "bloch-sphere",
  hook: {
    analogy: "A qubit is a pointer on a sphere: its direction controls the chance of measuring 0 or 1.",
    question: "How do gates move a quantum state, and what changes when phase changes?",
    invitation: "Try a |+> state, rotate around Z, and watch probabilities stay fixed while phase changes.",
  },
  mission: {
    title: "Navigate one qubit",
    estimatedMinutes: 6,
    difficulty: "Beginner",
    steps: [
      {
        id: "basis",
        title: "Start from a measurable pole",
        question: "If a state points at a pole, what should measurement do?",
        instruction: "Use a preset or theta slider so one measurement outcome is almost certain.",
        focusControl: "preset-state",
        focusVisual: "bloch-sphere",
        prediction: {
          prompt: "What evidence should confirm that the qubit is near a basis state?",
          options: [
            { id: "probability", label: "One probability should be near 1." },
            { id: "phase", label: "Phi should decide 0 versus 1." },
            { id: "equal", label: "Both probabilities should be equal." },
          ],
        },
        completion: (ctx) => numberFrom(ctx, "p0") > 0.96 || numberFrom(ctx, "p1") > 0.96,
        successMessage: "The evidence is near-deterministic: one outcome dominates the readout.",
        explanation: "Theta controls how far the pointer sits between the north and south poles.",
        hint: "The |0> and |1> presets are the fastest way to see a pole state.",
      },
      {
        id: "balanced",
        title: "Create a balanced superposition",
        question: "Can a single state make 0 and 1 equally likely?",
        instruction: "Move theta near 90 degrees or choose a plus-state preset.",
        focusControl: "theta",
        focusVisual: "bloch-sphere",
        prediction: {
          prompt: "What should the probability bars show at the equator?",
          options: [
            { id: "half", label: "P(0) and P(1) should both be about 0.5." },
            { id: "zero", label: "One probability should drop to 0." },
            { id: "random", label: "The readout should become random noise." },
          ],
        },
        completion: (ctx) => Math.abs(numberFrom(ctx, "p0") - 0.5) < 0.06,
        successMessage: "The state is on the equator, so measurement is balanced between 0 and 1.",
        explanation: "Superposition here is visible as probability balance, not as hidden randomness.",
        hint: "Set theta to 90 degrees. Phi can be any angle for this step.",
      },
      {
        id: "phase",
        title: "Change phase without changing probability",
        question: "Can the qubit change while the measurement probabilities stay the same?",
        instruction: "Keep theta near 90 degrees, then change phi or apply an Rz rotation.",
        focusControl: "phi",
        focusVisual: "bloch-sphere",
        completion: (ctx) =>
          Math.abs(numberFrom(ctx, "p0") - 0.5) < 0.08 && numberFrom(ctx, "phi") > 0.35,
        successMessage: "Phi changed the direction around the equator while P(0) and P(1) stayed balanced.",
        explanation: "Phase is invisible to this one measurement basis, but it matters once later gates interfere.",
        hint: "Use |+>, then drag Phi or press Rz with a visible rotation angle.",
      },
      {
        id: "target-one",
        title: "Reach the opposite pole",
        question: "Which move flips the state from the north pole to the south pole?",
        instruction: "Use a preset or gate so P(1) becomes almost certain.",
        focusControl: "gate",
        focusVisual: "bloch-sphere",
        completion: (ctx) => numberFrom(ctx, "p1") > 0.96,
        successMessage: "The state is now near |1>, the opposite measurement pole.",
        explanation: "A gate acts as a rotation in state space, not as a classical switch on a hidden bit.",
        hint: "From |0>, the X gate sends the pointer to the opposite pole.",
      },
    ],
    conclusion: {
      takeaway: "A single qubit is best understood as a direction whose measurement evidence depends on angle.",
      evidence: (ctx) =>
        `Your final state has P(0) = ${numberFrom(ctx, "p0").toFixed(3)} and P(1) = ${numberFrom(ctx, "p1").toFixed(3)}.`,
      equation: "|psi> = cos(theta/2)|0> + e^(i phi) sin(theta/2)|1>",
      nextLab: "Next: combine gates and multiple qubits in Circuit Playground.",
      nextLabHref: "/lab/circuit",
    },
  },
  modelScope:
    "This page performs an exact single-qubit statevector calculation in the browser. It does not sample hardware noise or run on a quantum device.",
  definitions: [
    { term: "Theta", meaning: "The polar angle controlling movement between the |0> and |1> measurement poles." },
    { term: "Phi", meaning: "The azimuthal phase angle around the equator; it can change while Z-basis probabilities stay fixed." },
    { term: "Gate", meaning: "A reversible transformation represented here as a rotation of the qubit state." },
  ],
  researchNotes: ["Angles and amplitudes are computed as a normalized pure state.", "No shot sampling, decoherence, gate error, or hardware calibration is included."],
  screenReaderSummary: (ctx) => `Theta ${numberFrom(ctx, "theta").toFixed(2)} radians, phi ${numberFrom(ctx, "phi").toFixed(2)} radians, probability zero ${numberFrom(ctx, "p0").toFixed(3)}, probability one ${numberFrom(ctx, "p1").toFixed(3)}.`,
  insights: [
    {
      id: "balanced",
      tag: "discovery",
      headline: "You found the equator",
      body: "When P(0) and P(1) are both near 0.5, the state is balanced between the two measurement outcomes.",
      condition: (ctx) => Math.abs(numberFrom(ctx, "p0") - 0.5) < 0.04,
      priority: 2,
    },
    {
      id: "basis",
      tag: "tip",
      headline: "Near a basis pole",
      body: "Near the poles, measurement is almost deterministic even though phase may still be present.",
      condition: (ctx) => numberFrom(ctx, "p0") > 0.96 || numberFrom(ctx, "p1") > 0.96,
    },
  ],
  observe: (ctx) => `Theta ${numberFrom(ctx, "theta").toFixed(2)} rad, phi ${numberFrom(ctx, "phi").toFixed(2)} rad.`,
};
