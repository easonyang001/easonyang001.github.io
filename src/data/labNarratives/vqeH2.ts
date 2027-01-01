import { boolFrom, numberFrom } from "./context.ts";
import type { NarrativeConfig } from "./types.ts";

export const VQE_NARRATIVE: NarrativeConfig = {
  labSlug: "vqe-h2",
  hook: {
    analogy: "VQE is tuning an instrument until the molecule's energy note is as low as possible.",
    question: "How does a single ansatz angle approximate the ground-state energy of H2?",
    invitation: "Move theta by hand first, then press Optimize and compare the exact reference.",
  },
  mission: {
    title: "Find the molecule's lowest energy", estimatedMinutes: 9, difficulty: "Advanced",
    steps: [
      { id: "stretch", title: "Stretch the molecule", instruction: "Move the bond length beyond 1.2 angstrom and observe the energy surfaces.", focusControl: "bond-length", focusVisual: "pes", completion: (ctx) => numberFrom(ctx, "bondLength") > 1.2, successMessage: "Changing nuclear separation moved the molecular energy landscape.", explanation: "Bond length selects a different Hamiltonian and therefore a different ground-state problem." },
      { id: "manual", title: "Search the ansatz manually", instruction: "Move theta away from its starting value and look for a low point.", focusControl: "theta", focusVisual: "energy-theta", completion: (ctx) => numberFrom(ctx, "theta") > 0.35, successMessage: "Theta selected a different trial state and changed its expected energy.", explanation: "The curve maps one ansatz parameter to an energy expectation." },
      { id: "optimize", title: "Run optimization", instruction: "Press Optimize and inspect the selected minimum.", focusControl: "optimize", focusVisual: "energy-theta", completion: (ctx) => boolFrom(ctx, "optimized"), successMessage: "The optimizer followed the model's energy signal to a lower trial state.", explanation: "VQE minimizes an expectation value within the available ansatz family." },
      { id: "equilibrium", title: "Find equilibrium", instruction: "Move the bond length near 0.735 angstrom.", focusControl: "bond-length", focusVisual: "pes", completion: (ctx) => Math.abs(numberFrom(ctx, "bondLength") - 0.735) < 0.06, successMessage: "The cursor is near the model's equilibrium bond length.", explanation: "The minimum of the potential energy surface estimates the stable separation." },
      { id: "accuracy", title: "Accuracy challenge", instruction: "Optimize until the VQE error is below 0.02 Hartree.", focusControl: "optimize", focusVisual: "energy-theta", completion: (ctx) => numberFrom(ctx, "error", 1) < 0.02, successMessage: "The variational estimate is within 0.02 Hartree of the Exact value, the lowest energy in the |01>, |10> block of this calibrated model.", explanation: "The exact line is a model-internal benchmark, not an experimental measurement." },
    ],
    conclusion: { takeaway: "VQE searches a restricted trial-state landscape while bond length changes the Hamiltonian itself.", evidence: (ctx) => `At R = ${numberFrom(ctx, "bondLength").toFixed(2)} angstrom, the displayed error is ${numberFrom(ctx, "error").toFixed(6)} Hartree.`, equation: "E(theta, R) = <psi(theta)|H(R)|psi(theta)>", nextLab: "Next: see how optimization signals can vanish in Barren Plateau.", nextLabHref: "/lab/barren-plateau" },
  },
  modelScope: "A calibrated educational H2 model: two qubits, a one-parameter ansatz, and noiseless optimization. Its coefficients come from a calibrated analytic formula, not from STO-3G integrals, so it is not an ab initio chemistry result.",
  definitions: [{ term: "Hamiltonian", meaning: "The operator encoding the model's energy terms at a selected bond length." }, { term: "Ansatz", meaning: "A parameterized family of trial quantum states searched by VQE." }, { term: "Variational bound", meaning: "A trial state's expected energy cannot be below the exact ground energy of the states it is drawn from, here the |01>, |10> block." }],
  researchNotes: ["Exact means exact diagonalization within the |01>, |10> block, the only states this ansatz reaches. At most bond lengths the model has a lower |00> level outside that block, which is left out of the comparison.", "The optimizer follows the analytic gradient, is deterministic, and includes no shot noise."],
  screenReaderSummary: (ctx) => `Bond length ${numberFrom(ctx, "bondLength").toFixed(2)} angstrom; energy ${numberFrom(ctx, "currentEnergy").toFixed(5)} Hartree; error ${numberFrom(ctx, "error").toFixed(5)}.`,
  insights: [
    {
      id: "low-error",
      tag: "milestone",
      headline: "Close to the exact energy",
      body: "The variational state is now near the exact model for this bond length.",
      condition: (ctx) => numberFrom(ctx, "error", 1) < 0.02,
      priority: 3,
    },
    {
      id: "stretched",
      tag: "warning",
      headline: "Stretched bond",
      body: "Longer bond lengths make the potential surface flatter and the optimization signal subtler.",
      condition: (ctx) => numberFrom(ctx, "bondLength") > 1.5,
    },
  ],
  observe: (ctx) =>
    `R = ${numberFrom(ctx, "bondLength").toFixed(2)} A, E(theta) = ${numberFrom(ctx, "currentEnergy").toFixed(5)}.`,
};
