import { numberFrom, stringFrom } from "./context.ts";
import type { NarrativeConfig } from "./types.ts";

export const KERNEL_NARRATIVE: NarrativeConfig = {
  labSlug: "quantum-kernel",
  hook: {
    analogy: "A kernel is a similarity microscope: it decides which points look close after feature mapping.",
    question: "When does a quantum-style feature map align better with labels than an RBF kernel?",
    invitation: "Switch kernels and tune depth or gamma while watching the alignment readout.",
  },
  mission: {
    title: "Redraw similarity", estimatedMinutes: 9, difficulty: "Advanced",
    steps: [
      { id: "read", title: "Read a similarity matrix", instruction: "Choose a dataset and inspect diagonal versus off-diagonal cells.", focusControl: "dataset", focusVisual: "kernel-matrix", completion: (ctx) => numberFrom(ctx, "alignment") > 0, successMessage: "The matrix encodes pairwise similarity, with self-similarity on the diagonal.", explanation: "Each cell compares one data point with another under the selected feature map." },
      { id: "compare", title: "Compare kernel families", instruction: "Switch to RBF and compare both alignment readouts.", focusControl: "kernel", focusVisual: "kernel-matrix", completion: (ctx) => stringFrom(ctx, "kernelKind") === "rbf", successMessage: "You made a direct comparison between classical RBF and the quantum-style feature map.", explanation: "Different kernels redraw which inputs count as similar." },
      { id: "gamma", title: "Tune RBF gamma", instruction: "Move gamma below 0.3 or above 1.5 while RBF is selected.", focusControl: "gamma", focusVisual: "kernel-matrix", completion: (ctx) => stringFrom(ctx, "kernelKind") === "rbf" && (numberFrom(ctx, "gamma") < 0.3 || numberFrom(ctx, "gamma") > 1.5), successMessage: "Gamma changed the distance scale at which RBF similarity decays.", explanation: "Large gamma narrows neighborhoods; small gamma makes similarity broader." },
      { id: "depth", title: "Tune feature depth", instruction: "Select the quantum kernel and use a depth other than 2.", focusControl: "depth", focusVisual: "kernel-matrix", completion: (ctx) => stringFrom(ctx, "kernelKind") === "quantum" && numberFrom(ctx, "depth") !== 2, successMessage: "Feature depth changed the quantum-style similarity geometry.", explanation: "Depth modifies this simulated feature map; more depth is not automatically better." },
      { id: "alignment", title: "Alignment challenge", instruction: "Choose the Linear dataset and the Quantum kernel, then raise quantum feature depth to 5, until selected alignment reaches at least 0.45.", focusControl: "kernel", focusVisual: "kernel-matrix", completion: (ctx) => numberFrom(ctx, "alignment") >= 0.45, successMessage: "The selected similarity matrix now agrees strongly with this dataset's labels.", explanation: "Alignment is a descriptive training-set statistic, not a guarantee of classifier accuracy or quantum advantage.", hint: "Alignment on Linear climbs with depth and reaches 0.454 at depth 5. The other datasets, and RBF at any gamma on the slider, stay below 0.45." },
    ],
    conclusion: { takeaway: "A kernel changes the geometry of similarity, and alignment measures how that geometry agrees with labels.", evidence: (ctx) => `${stringFrom(ctx, "kernelKind")} alignment is ${numberFrom(ctx, "alignment").toFixed(3)}; quantum minus RBF is ${numberFrom(ctx, "comparisonGap").toFixed(3)}.`, equation: "K(x,y) = |<phi(x)|phi(y)>|^2", nextLab: "Next: use a trainable quantum model in VQC.", nextLabHref: "/lab/vqc" },
  },
  modelScope: "The quantum option is a noiseless browser-simulated feature map. Alignment is computed on generated data and does not establish quantum advantage or out-of-sample performance.",
  definitions: [{ term: "Kernel", meaning: "A function that returns a similarity score for two inputs." }, { term: "Feature map", meaning: "A transformation that represents inputs in a space where similarity is measured." }, { term: "Kernel alignment", meaning: "A normalized agreement score between the similarity matrix and same-class labels." }],
  researchNotes: ["Quantum and RBF matrices use the same generated points for direct comparison.", "Alignment should be evaluated alongside validation performance in real model selection."],
  screenReaderSummary: (ctx) => `${stringFrom(ctx, "kernelKind")} kernel alignment ${numberFrom(ctx, "alignment").toFixed(3)} at depth ${numberFrom(ctx, "depth")} and gamma ${numberFrom(ctx, "gamma").toFixed(2)}.`,
  insights: [
    {
      id: "quantum-better",
      tag: "discovery",
      headline: "Quantum map is aligning better",
      body: "For this setting, the feature-map kernel agrees with label similarity more than the RBF baseline.",
      condition: (ctx) => numberFrom(ctx, "quantumAlignment") > numberFrom(ctx, "rbfAlignment") + 0.03,
      priority: 2,
    },
    {
      id: "rbf-better",
      tag: "tip",
      headline: "Classical baseline is strong here",
      body: "The RBF kernel can still be the better similarity function for simple geometric datasets.",
      condition: (ctx) => numberFrom(ctx, "rbfAlignment") > numberFrom(ctx, "quantumAlignment") + 0.03,
    },
  ],
  observe: (ctx) =>
    `${stringFrom(ctx, "kernelKind", "kernel")} alignment is ${numberFrom(ctx, "alignment").toFixed(3)}.`,
};
