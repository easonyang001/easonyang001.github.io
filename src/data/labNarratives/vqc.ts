import { numberFrom, stringFrom } from "./context.ts";
import type { NarrativeConfig } from "./types.ts";

export const VQC_NARRATIVE: NarrativeConfig = {
  labSlug: "vqc",
  hook: {
    analogy: "A variational classifier is a small adjustable lens: training turns the lens until classes separate.",
    question: "How do depth, learning rate, and data shape affect the decision boundary?",
    invitation: "Train for a few epochs, pause, then step manually to see how loss and boundary co-evolve.",
  },
  mission: {
    title: "Teach a quantum model", estimatedMinutes: 10, difficulty: "Advanced",
    steps: [
      { id: "dataset", title: "Read the dataset", instruction: "Choose a dataset and inspect where its classes overlap.", focusControl: "dataset", focusVisual: "decision-boundary", completion: (ctx) => stringFrom(ctx, "datasetSlug").length > 0, successMessage: "You identified the geometry the classifier must learn.", explanation: "The point layout sets the classification problem before training begins." },
      { id: "one-step", title: "Watch one update", instruction: "Reset, then press Step once.", focusControl: "training", focusVisual: "loss-curve", completion: (ctx) => numberFrom(ctx, "epoch") >= 1, successMessage: "One parameter update produced a measured loss and a new model state.", explanation: "The parameter-shift gradient links circuit evaluations to the weight update.", hint: "Use Reset and then Step." },
      { id: "rate", title: "Test the learning rate", instruction: "Choose a rate below 0.15 or above 0.8, then run at least two steps.", focusControl: "learning-rate", focusVisual: "loss-curve", completion: (ctx) => numberFrom(ctx, "epoch") >= 2 && (numberFrom(ctx, "learningRate") < 0.15 || numberFrom(ctx, "learningRate") > 0.8), successMessage: "The loss trace now reflects a deliberately cautious or aggressive update size.", explanation: "Learning rate changes update size, not model capacity.", hint: "Change the rate, Reset, then Step twice." },
      { id: "capacity", title: "Change model capacity", instruction: "Use three or more layers and train the model.", focusControl: "layers", focusVisual: "decision-boundary", completion: (ctx) => numberFrom(ctx, "layers") >= 3 && numberFrom(ctx, "epoch") >= 1, successMessage: "Additional layers changed the parameterized boundary family.", explanation: "More layers add trainable freedom but can also make optimization harder." },
      { id: "accuracy", title: "Accuracy challenge", instruction: "On Two Moons, try 3 layers at learning rate 0.2 (seed 42) and train to epoch 80, until accuracy reaches at least 80%.", focusControl: "training", focusVisual: "decision-boundary", completion: (ctx) => numberFrom(ctx, "accuracy") >= 0.8, successMessage: "The current model classifies at least four out of five training points correctly.", explanation: "Training accuracy is evidence on this generated dataset, not proof of generalization.", hint: "The starting 2 layers end near 75% after 80 epochs on Two Moons. A third layer lets the boundary bend further. Concentric Circles stays below 80% in this model." },
    ],
    conclusion: { takeaway: "Training connects circuit parameters, gradient-based updates, loss, and the visible decision boundary.", evidence: (ctx) => `After ${numberFrom(ctx, "epoch")} epochs, loss is ${numberFrom(ctx, "loss").toFixed(4)} and training accuracy is ${(numberFrom(ctx, "accuracy") * 100).toFixed(1)}%.`, equation: "theta <- theta - eta * grad L(theta)", nextLab: "Next: investigate vanishing training signals in Barren Plateau.", nextLabHref: "/lab/barren-plateau" },
  },
  modelScope: "This educational two-qubit classifier uses generated training data and noiseless browser simulation. It makes no claim of quantum advantage or test-set generalization.",
  definitions: [{ term: "Loss", meaning: "A scalar penalty measuring disagreement between model predictions and labels." }, { term: "Learning rate", meaning: "The multiplier controlling each parameter update's size." }, { term: "Decision boundary", meaning: "The set of inputs where the model is equally uncertain between classes." }],
  researchNotes: ["Seed and layer count make initialization reproducible.", "Accuracy shown here is training accuracy on a small generated dataset."],
  screenReaderSummary: (ctx) => `Epoch ${numberFrom(ctx, "epoch")}; loss ${numberFrom(ctx, "loss").toFixed(4)}; accuracy ${(numberFrom(ctx, "accuracy") * 100).toFixed(1)} percent.`,
  insights: [
    {
      id: "accurate",
      tag: "milestone",
      headline: "High accuracy reached",
      body: "The current parameters separate most training points. Try reducing layers to see if the model still holds.",
      condition: (ctx) => numberFrom(ctx, "accuracy") >= 0.85,
      priority: 3,
    },
    {
      id: "learning",
      tag: "discovery",
      headline: "Training is underway",
      body: "Loss is the feedback signal; the parameter-shift rule turns it into updates for circuit angles.",
      condition: (ctx) => numberFrom(ctx, "epoch") > 0,
    },
  ],
  observe: (ctx) =>
    `Epoch ${numberFrom(ctx, "epoch")} with loss ${numberFrom(ctx, "loss").toFixed(4)} and accuracy ${numberFrom(ctx, "accuracy").toFixed(3)}.`,
};
