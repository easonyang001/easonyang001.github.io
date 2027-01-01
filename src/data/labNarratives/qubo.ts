import { boolFrom, numberFrom, stringFrom } from "./context.ts";
import type { NarrativeConfig } from "./types.ts";

export const QUBO_NARRATIVE: NarrativeConfig = {
  labSlug: "qubo",
  hook: {
    analogy: "A QUBO is a scoreboard for yes/no choices: every bitstring gets an energy score.",
    question: "How do diagonal rewards and pairwise penalties shape the best binary decision?",
    invitation: "Edit one matrix cell and watch which bitstring becomes the best solution.",
  },
  mission: {
    title: "Turn decisions into energy", estimatedMinutes: 9, difficulty: "Intermediate",
    steps: [
      { id: "binary", title: "Read binary decisions", instruction: "Choose a template and connect each bit to its named decision.", focusControl: "template", focusVisual: "energy-ranking", completion: (ctx) => stringFrom(ctx, "templateSlug").length > 0, successMessage: "Each ranked bitstring is now a complete yes/no decision assignment.", explanation: "A QUBO gives every assignment an energy score." },
      { id: "interaction", title: "Change an interaction", instruction: "Edit an upper-triangle matrix cell and observe the winning bitstring or energy.", focusControl: "matrix", focusVisual: "qubo-matrix", completion: (ctx) => boolFrom(ctx, "matrixEdited"), successMessage: "Changing one coefficient reshaped the energy assigned to related decisions.", explanation: "Diagonal terms score individual bits; off-diagonal terms score pairs.", hint: "Change any enabled matrix input by at least 0.5." },
      { id: "constraint", title: "Add a constraint", instruction: "Require an exact selected count.", focusControl: "constraint", focusVisual: "energy-ranking", completion: (ctx) => numberFrom(ctx, "requiredCount", -1) >= 0, successMessage: "The ranking now labels solutions by feasibility as well as energy.", explanation: "Feasibility is a separate fact from the unconstrained QUBO energy." },
      { id: "penalty", title: "Observe penalty failure", instruction: "Keep penalty low and choose a count for which the lowest-energy assignment is infeasible.", focusControl: "penalty", focusVisual: "energy-ranking", completion: (ctx) => numberFrom(ctx, "penaltyStrength") <= 1 && !boolFrom(ctx, "bestFeasible", true), successMessage: "The weak penalty let an infeasible assignment retain the lowest total energy.", explanation: "A weak or absent penalty lets infeasible assignments win.", hint: "Try a required count far from the number of 1s in the current best bitstring." },
      { id: "compare", title: "Tune the penalty", instruction: "Raise penalty until a feasible assignment wins the exact ranking.", focusControl: "penalty", focusVisual: "energy-ranking", completion: (ctx) => numberFrom(ctx, "penaltyStrength") > 1 && boolFrom(ctx, "bestFeasible"), successMessage: "The encoded penalty is now strong enough for a feasible assignment to win.", explanation: "Penalty choice changes the optimization landscape and must dominate the benefit of violating the rule." },
    ],
    conclusion: { takeaway: "QUBO modeling links named binary decisions, matrix coefficients, feasibility, and an energy-ranked solution space.", evidence: (ctx) => `The best raw assignment is ${stringFrom(ctx, "bestBits")} with energy ${numberFrom(ctx, "bestEnergy").toFixed(2)} and is ${boolFrom(ctx, "bestFeasible") ? "feasible" : "infeasible"}.`, equation: "min_x x^T Q x,  x_i in {0,1}", nextLab: "Next: search rugged energy landscapes with Annealing.", nextLabHref: "/lab/annealing" },
  },
  modelScope: "Exact enumeration is used for these small browser instances; the greedy result is a deterministic local-search baseline. No claim is made about large-scale performance.",
  definitions: [{ term: "QUBO", meaning: "A quadratic objective over binary variables with no explicit constraints." }, { term: "Penalty", meaning: "An added energy term intended to make rule violations unattractive." }, { term: "Feasible", meaning: "An assignment satisfying the selected real-world rule, independent of its raw objective energy." }],
  researchNotes: ["Only diagonal and upper-triangle entries contribute in this representation.", "CSV export contains the full exact ranking and feasibility labels."],
  screenReaderSummary: (ctx) => `Best bitstring ${stringFrom(ctx, "bestBits")}, energy ${numberFrom(ctx, "bestEnergy").toFixed(2)}, ${boolFrom(ctx, "bestFeasible") ? "feasible" : "infeasible"}.`,
  insights: [
    {
      id: "infeasible-best",
      tag: "warning",
      headline: "Best energy violates the count rule",
      body: "The unconstrained objective wants a different number of selected variables. Penalties or constraints need tuning.",
      condition: (ctx) => !boolFrom(ctx, "bestFeasible", true),
      priority: 3,
    },
    {
      id: "greedy-match",
      tag: "milestone",
      headline: "Greedy found the exact best",
      body: "The local-search baseline landed on the same bitstring as exhaustive search for this small QUBO.",
      condition: (ctx) => stringFrom(ctx, "bestBits") === stringFrom(ctx, "greedyBits"),
    },
  ],
  observe: (ctx) =>
    `Best bitstring ${stringFrom(ctx, "bestBits")} has energy ${numberFrom(ctx, "bestEnergy").toFixed(2)}.`,
};
