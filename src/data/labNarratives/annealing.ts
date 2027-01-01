import { numberFrom, stringFrom } from "./context.ts";
import type { NarrativeConfig } from "./types.ts";

export const ANNEALING_NARRATIVE: NarrativeConfig = {
  labSlug: "annealing",
  hook: {
    analogy: "Annealing is hiking in fog while the weather cools: early wandering helps escape valleys, later steps settle.",
    question: "How does temperature decide whether the search accepts a worse move?",
    invitation: "Raise initial temperature, slow the cooling rate, and scrub the trace slider.",
  },
  mission: {
    title: "Escape the false valley", estimatedMinutes: 9, difficulty: "Intermediate",
    steps: [
      { id: "greedy", title: "Freeze the search", instruction: "Set initial temperature below 0.4 and use the double-well landscape.", focusControl: "temperature", focusVisual: "landscape", completion: (ctx) => numberFrom(ctx, "initialTemperature") < 0.4 && stringFrom(ctx, "landscapeSlug") === "double-well", successMessage: "The nearly frozen run has little ability to cross uphill barriers.", explanation: "Low temperature makes worse moves exponentially unlikely." },
      { id: "explore", title: "Allow exploration", instruction: "Raise initial temperature above 3 and inspect accepted moves.", focusControl: "temperature", focusVisual: "landscape", completion: (ctx) => numberFrom(ctx, "initialTemperature") > 3 && numberFrom(ctx, "acceptedRatio") > 0.35, successMessage: "The hotter run accepted enough moves to explore beyond its current basin.", explanation: "Early uphill moves trade short-term energy for access to other valleys." },
      { id: "cool", title: "Control cooling", instruction: "Set cooling below 0.96 and move the trace from early to late steps.", focusControl: "cooling", focusVisual: "best-trace", completion: (ctx) => numberFrom(ctx, "coolingRate") < 0.96 && numberFrom(ctx, "step") > 30, successMessage: "Temperature now falls fast enough to visibly shift from exploration toward settling.", explanation: "The cooling rate controls how long uphill acceptance remains plausible." },
      { id: "minimum", title: "Find the global basin", instruction: "Tune temperature and cooling until best energy reaches the lowest 10% of the plotted range.", focusControl: "cooling", focusVisual: "landscape", completion: (ctx) => numberFrom(ctx, "bestEnergyRatio", 1) < 0.1, successMessage: "The run reached the plotted landscape's best basin.", explanation: "Success is measured against the sampled landscape, not guaranteed by the method." },
      { id: "repeat", title: "Test repeatability", instruction: "Change the seed and compare the final best energy.", focusControl: "trace", focusVisual: "best-trace", completion: (ctx) => numberFrom(ctx, "seed") !== 7, successMessage: "A new seed produced a second stochastic trajectory for comparison.", explanation: "Repeated seeded trials reveal outcome variability that one run hides." },
    ],
    conclusion: { takeaway: "Temperature governs the probability of accepting uphill moves, while cooling determines when exploration gives way to exploitation.", evidence: (ctx) => `This run accepted ${Math.round(numberFrom(ctx, "acceptedRatio") * 100)}% of proposals and reached best energy ${numberFrom(ctx, "bestEnergy").toFixed(3)}.`, equation: "P(accept uphill) = exp(-Delta E / T)", nextLab: "Next: formulate a decision landscape in QUBO Solver.", nextLabHref: "/lab/qubo" },
  },
  modelScope: "This is classical simulated annealing on small one-dimensional synthetic landscapes. It is not quantum annealing and does not guarantee a global optimum.",
  definitions: [{ term: "Temperature", meaning: "A search parameter controlling tolerance for uphill energy moves." }, { term: "Acceptance", meaning: "Whether a proposed move becomes the next state." }, { term: "Cooling schedule", meaning: "The rule that lowers temperature as the run progresses." }],
  researchNotes: ["Seeded pseudo-randomness makes each configured run reproducible.", "The displayed best is compared with the fully sampled one-dimensional landscape."],
  screenReaderSummary: (ctx) => `Step ${numberFrom(ctx, "step")}; temperature ${numberFrom(ctx, "temperature").toFixed(3)}; current energy ${numberFrom(ctx, "currentEnergy").toFixed(3)}; best ${numberFrom(ctx, "bestEnergy").toFixed(3)}.`,
  insights: [
    {
      id: "many-accepted",
      tag: "discovery",
      headline: "Lots of exploration",
      body: "A high acceptance ratio means the search is still willing to move across the landscape.",
      condition: (ctx) => numberFrom(ctx, "acceptedRatio") > 0.65,
    },
    {
      id: "near-min",
      tag: "milestone",
      headline: "Near the best basin",
      body: "The current best energy is close to the lowest sampled region of the landscape.",
      condition: (ctx) => numberFrom(ctx, "bestEnergyRatio", 1) < 0.12,
      priority: 2,
    },
  ],
  observe: (ctx) =>
    `Step ${numberFrom(ctx, "step")} at T = ${numberFrom(ctx, "temperature").toFixed(3)}; accepted ${Math.round(
      numberFrom(ctx, "acceptedRatio") * 100
    )}%.`,
};
