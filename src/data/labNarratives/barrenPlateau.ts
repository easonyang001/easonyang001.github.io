import { numberFrom, stringFrom } from "./context.ts";
import type { NarrativeConfig } from "./types.ts";

export const BARREN_NARRATIVE: NarrativeConfig = {
  labSlug: "barren-plateau",
  hook: {
    analogy: "A barren plateau is a volume knob stuck near silence: gradients become too small to guide learning.",
    question: "Why do global costs lose gradient signal as qubit count and depth grow?",
    invitation: "Compare global and local costs at the same width, then increase depth.",
  },
  mission: {
    title: "When the learning signal disappears", estimatedMinutes: 8, difficulty: "Advanced",
    steps: [
      { id: "healthy", title: "Start with a healthy signal", instruction: "Use at most three qubits and shallow depth.", focusControl: "qubits", focusVisual: "gradient-samples", completion: (ctx) => numberFrom(ctx, "qubits") <= 3 && numberFrom(ctx, "depth") <= 8, successMessage: "The modeled gradients retain a visibly broad distribution.", explanation: "Larger gradient spread gives an optimizer a stronger directional signal." },
      { id: "width", title: "Increase width", instruction: "Raise the global-cost circuit to at least eight qubits.", focusControl: "qubits", focusVisual: "variance-trend", completion: (ctx) => numberFrom(ctx, "qubits") >= 8 && stringFrom(ctx, "scope") === "global", successMessage: "The log-scale variance fell sharply as width increased.", explanation: "This conceptual global-cost model encodes exponential variance decay with width." },
      { id: "scope", title: "Compare cost scope", instruction: "Switch from global to local cost at high width.", focusControl: "scope", focusVisual: "variance-trend", completion: (ctx) => numberFrom(ctx, "qubits") >= 8 && stringFrom(ctx, "scope") === "local", successMessage: "The local-cost trend decays more gently in this model.", explanation: "Cost locality can preserve trainability, though it does not remove every optimization difficulty." },
      { id: "depth", title: "Increase depth", instruction: "Set depth to at least 20 and inspect the sampled gradients.", focusControl: "depth", focusVisual: "gradient-samples", completion: (ctx) => numberFrom(ctx, "depth") >= 20, successMessage: "Greater depth further compressed the modeled gradient scale.", explanation: "Highly expressive random circuits can concentrate behavior and weaken local training signals." },
      { id: "design", title: "Design a trainable configuration", instruction: "Use local cost, six or fewer qubits, and depth below 12.", focusControl: "scope", focusVisual: "variance-trend", completion: (ctx) => stringFrom(ctx, "scope") === "local" && numberFrom(ctx, "qubits") <= 6 && numberFrom(ctx, "depth") < 12, successMessage: "Your configuration preserves a stronger modeled gradient signal.", explanation: "Problem-informed, local, shallower designs can be easier to train than random global alternatives." },
    ],
    conclusion: { takeaway: "Trainability depends on circuit scale, depth, and cost design; expressivity alone is not the goal.", evidence: (ctx) => `The conceptual model gives variance ${numberFrom(ctx, "variance").toExponential(2)} for ${numberFrom(ctx, "qubits")} qubits, depth ${numberFrom(ctx, "depth")}, and ${stringFrom(ctx, "scope")} cost.`, equation: "Var[dC/dtheta] -> 0 as scale increases", nextLab: "Next: return to VQC and watch the optimizer use a real loss signal.", nextLabHref: "/lab/vqc" },
  },
  modelScope: "This page is a seeded conceptual statistical model of barren-plateau trends, not a full quantum-circuit simulation or empirical theorem check. Values illustrate expected qualitative scaling only.",
  definitions: [{ term: "Gradient variance", meaning: "How broadly gradient values vary across random parameter samples." }, { term: "Barren plateau", meaning: "A region where gradients concentrate near zero, making optimization direction difficult to detect." }, { term: "Log scale", meaning: "An axis where equal spacing represents multiplication, used here to reveal changes across many orders of magnitude." }],
  researchNotes: ["The global and local curves are explicit educational scaling models.", "Real trainability also depends on initialization, ansatz structure, data, noise, and optimizer."],
  screenReaderSummary: (ctx) => `${numberFrom(ctx, "qubits")} qubits, depth ${numberFrom(ctx, "depth")}, ${stringFrom(ctx, "scope")} cost, modeled variance ${numberFrom(ctx, "variance").toExponential(2)}.`,
  insights: [
    {
      id: "global-wide",
      tag: "warning",
      headline: "Global cost is fading",
      body: "At this width, global cost gradients are exponentially suppressed in the model.",
      condition: (ctx) => stringFrom(ctx, "scope") === "global" && numberFrom(ctx, "qubits") >= 8,
      priority: 3,
    },
    {
      id: "local-cost",
      tag: "tip",
      headline: "Local costs preserve more signal",
      body: "Local objectives usually degrade more gently, which is why cost design matters.",
      condition: (ctx) => stringFrom(ctx, "scope") === "local",
    },
  ],
  observe: (ctx) =>
    `${numberFrom(ctx, "qubits")} qubits, depth ${numberFrom(ctx, "depth")}, variance ${numberFrom(ctx, "variance").toExponential(2)}.`,
};
